/**
 * Bolo Khata - offline voice command parser (no API key needed).
 *
 * Speech-to-text gives us text in Devanagari, Telugu script or Latin
 * (often mixed). We transliterate everything to a rough Latin form,
 * normalise spelling, then match intents, numbers, units, items and
 * customer names with fuzzy matching. All money maths happens later in
 * the controller, never here and never in an LLM.
 */

// ---------- Transliteration (Devanagari / Telugu -> rough Latin) ----------

const DEV_CONS = {
  'क': 'k', 'ख': 'kh', 'ग': 'g', 'घ': 'gh', 'ङ': 'n', 'च': 'ch', 'छ': 'chh', 'ज': 'j', 'झ': 'jh', 'ञ': 'n',
  'ट': 't', 'ठ': 'th', 'ड': 'd', 'ढ': 'dh', 'ण': 'n', 'त': 't', 'थ': 'th', 'द': 'd', 'ध': 'dh', 'न': 'n',
  'प': 'p', 'फ': 'ph', 'ब': 'b', 'भ': 'bh', 'म': 'm', 'य': 'y', 'र': 'r', 'ल': 'l', 'व': 'v', 'श': 'sh',
  'ष': 'sh', 'स': 's', 'ह': 'h', 'क़': 'q', 'ख़': 'kh', 'ग़': 'g', 'ज़': 'z', 'ड़': 'r', 'ढ़': 'rh', 'फ़': 'f'
};
const DEV_VOWELS = { 'अ': 'a', 'आ': 'aa', 'इ': 'i', 'ई': 'ee', 'उ': 'u', 'ऊ': 'oo', 'ऋ': 'ri', 'ए': 'e', 'ऐ': 'ai', 'ओ': 'o', 'औ': 'au' };
const DEV_MATRAS = { 'ा': 'aa', 'ि': 'i', 'ी': 'ee', 'ु': 'u', 'ू': 'oo', 'ृ': 'ri', 'े': 'e', 'ै': 'ai', 'ो': 'o', 'ौ': 'au', 'ॉ': 'o', 'ॅ': 'e' };
const DEV_MARKS = { 'ं': 'n', 'ँ': 'n', 'ः': 'h' };

const TEL_CONS = {
  'క': 'k', 'ఖ': 'kh', 'గ': 'g', 'ఘ': 'gh', 'చ': 'ch', 'ఛ': 'chh', 'జ': 'j', 'ఝ': 'jh', 'ట': 't', 'ఠ': 'th',
  'డ': 'd', 'ఢ': 'dh', 'ణ': 'n', 'త': 't', 'థ': 'th', 'ద': 'd', 'ధ': 'dh', 'న': 'n', 'ప': 'p', 'ఫ': 'ph',
  'బ': 'b', 'భ': 'bh', 'మ': 'm', 'య': 'y', 'ర': 'r', 'ల': 'l', 'వ': 'v', 'శ': 'sh', 'ష': 'sh', 'స': 's',
  'హ': 'h', 'ళ': 'l', 'ఱ': 'r'
};
const TEL_VOWELS = { 'అ': 'a', 'ఆ': 'aa', 'ఇ': 'i', 'ఈ': 'ee', 'ఉ': 'u', 'ఊ': 'oo', 'ఋ': 'ru', 'ఎ': 'e', 'ఏ': 'e', 'ఐ': 'ai', 'ఒ': 'o', 'ఓ': 'o', 'ఔ': 'au' };
const TEL_MATRAS = { 'ా': 'aa', 'ి': 'i', 'ీ': 'ee', 'ు': 'u', 'ూ': 'oo', 'ృ': 'ru', 'ె': 'e', 'ే': 'e', 'ై': 'ai', 'ొ': 'o', 'ో': 'o', 'ౌ': 'au' };
const TEL_MARKS = { 'ం': 'n', 'ః': 'h' };

function transliterateWord(word) {
  const chars = Array.from(word.normalize('NFC'));
  let out = '';
  for (let i = 0; i < chars.length; i++) {
    let c = chars[i];
    if (chars[i + 1] === '़') { c = c + '़'; i++; } // nukta
    const next = chars[i + 1];
    const isDev = DEV_CONS[c] !== undefined;
    const isTel = TEL_CONS[c] !== undefined;
    if (isDev || isTel) {
      const afterVowel = /[aeiou]$/.test(out);
      out += isDev ? DEV_CONS[c] : TEL_CONS[c];
      const matras = isDev ? DEV_MATRAS : TEL_MATRAS;
      if (matras[next]) { out += matras[next]; i++; }
      else if (next === '्' || next === '్') { i++; }
      else if (isDev && (next === undefined)) { /* Hindi drops the final 'a' */ }
      else if (isDev && i > 0 && afterVowel && DEV_CONS[next] !== undefined &&
               DEV_MATRAS[chars[i + 2] === '़' ? chars[i + 3] : chars[i + 2]]) {
        /* Hindi also drops a middle 'a' before a syllable with a vowel sign: कितना = kitnaa, सबसे = sabse */
      }
      else { out += 'a'; }
    } else if (DEV_VOWELS[c] || TEL_VOWELS[c]) {
      out += DEV_VOWELS[c] || TEL_VOWELS[c];
    } else if (c === 'ం' && next === undefined) {
      out += 'm'; // Telugu anusvara at the end of a word: biyyam
    } else if (DEV_MARKS[c] || TEL_MARKS[c]) {
      out += DEV_MARKS[c] || TEL_MARKS[c];
    } else if (/[a-z0-9.]/.test(c)) {
      out += c;
    }
  }
  return out;
}

// Rough phonetic key so "cheeni", "chini" and "चीनी" all compare equal.
function phonetic(word) {
  if (/^\d+(\.\d+)?$/.test(word)) return word;
  return word
    .toLowerCase()
    .replace(/aa/g, 'a').replace(/ee/g, 'i').replace(/oo/g, 'u')
    .replace(/ph/g, 'f').replace(/z/g, 'j').replace(/w/g, 'v').replace(/q/g, 'k')
    .replace(/(.)\1+/g, '$1');
}

function levenshtein(a, b) {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
  }
  return dp[a.length][b.length];
}

function similarity(a, b) {
  if (!a || !b) return 0;
  if (a === b) return 1;
  return 1 - levenshtein(a, b) / Math.max(a.length, b.length);
}

// ---------- Lexicons (all compared after phonetic()) ----------

const NUMBER_WORDS = {
  1: ['one', 'ek', 'okati', 'oka'], 2: ['two', 'do', 'rendu'], 3: ['three', 'tin', 'teen', 'mudu'],
  4: ['four', 'char', 'nalugu'], 5: ['five', 'panch', 'aidu', 'idu'], 6: ['six', 'chhah', 'chhe', 'che', 'aru'],
  7: ['seven', 'sat', 'edu'], 8: ['eight', 'ath', 'enimidi'], 9: ['nine', 'nau', 'tomidi'], 10: ['ten', 'das', 'padi'],
  11: ['eleven', 'gyarah'], 12: ['twelve', 'barah', 'dozen', 'darjan'], 15: ['fifteen', 'pandrah', 'padihenu'],
  20: ['twenty', 'bis', 'iravai'], 25: ['twentyfive', 'pachis'], 30: ['thirty', 'tis', 'mupai'],
  40: ['forty', 'chalis', 'nalabai'], 50: ['fifty', 'pachas', 'yabai'],
  0.5: ['half', 'adha', 'adhi', 'ara'], 0.25: ['quarter', 'pav'], 1.5: ['dedh', 'derh'], 2.5: ['dhai', 'adhai']
};
const MULTIPLIERS = { 100: ['hundred', 'sau', 'vanda', 'vandala'], 1000: ['thousand', 'hajar', 'veyi'] };

const UNIT_WORDS = {
  kg: ['kilo', 'kg', 'kgs', 'kilogram', 'keji'], gram: ['gram', 'grams', 'gm', 'gramu'],
  litre: ['litre', 'liter', 'litar', 'ltr', 'l', 'litaru'], ml: ['ml'],
  piece: ['packet', 'packets', 'paket', 'paiket', 'pack', 'piece', 'pieces', 'pis', 'pc', 'pcs', 'bottle', 'botal', 'dabba', 'mukka']
};

const KEYWORDS = {
  confirm: ['han', 'ha', 'haji', 'yes', 'yeah', 'ok', 'okay', 'oke', 'thik', 'sahi', 'avunu', 'sare', 'confirm', 'correct'],
  cancel: ['nahin', 'nahi', 'no', 'cancel', 'mat', 'kadu', 'vadu', 'rad', 'galat', 'wrong'],
  credit: ['udhar', 'udhari', 'credit', 'khate', 'khata', 'apu', 'udera', 'baki'],
  cash: ['cash', 'kaish', 'kesh', 'nakad', 'nagadu', 'nagad'],
  upi: ['upi', 'phonepe', 'gpay', 'paytm', 'online'],
  stock_in: ['aya', 'ayi', 'aye', 'stock', 'received', 'purchase', 'purchased', 'kharida', 'kharidi', 'vachindi', 'vachchindi', 'konanu', 'maal'],
  expense: ['kharcha', 'kharch', 'kharchu', 'expense', 'paid', 'spent', 'bijali', 'bijli', 'kiraya', 'rent', 'salary', 'tankha', 'current', 'adde', 'jitam', 'bil'],
  low: ['khatam', 'khatm', 'low', 'running', 'ayipotundi', 'ayipoyindi', 'ayipotunay', 'ayipotunnayi', 'reorder'],
  question: ['kiska', 'kisaka', 'kisaki', 'kisake', 'kiske', 'kis', 'kaun', 'kaunsa', 'kitna', 'kitni', 'kitne', 'kitana', 'kitani', 'kitane',
    'kya', 'kaisa', 'kaisi', 'kaise', 'kab', 'batao', 'bataiye', 'bataye', 'dikhao', 'who', 'whose', 'which', 'what', 'whats', 'how', 'when',
    'show', 'list', 'evaru', 'enta', 'entha', 'enti', 'emi', 'emiti', 'ela', 'enni', 'cheppu', 'chupinchu'],
  // question topics
  profit: ['profit', 'profits', 'munafa', 'fayda', 'fayada', 'kamai', 'kamaya', 'labham', 'labh', 'margin', 'earning', 'earnings', 'earned', 'nuksan', 'loss', 'nashtam'],
  sales: ['bikri', 'biki', 'bika', 'bike', 'becha', 'beche', 'sales', 'sale', 'sell', 'sold', 'selling', 'amakalu', 'aminavi', 'amukunu', 'revenue', 'gala', 'turnover', 'dhanda'],
  spend: ['kharcha', 'kharch', 'kharche', 'kharchu', 'kharchulu', 'expense', 'expenses', 'spent', 'spend', 'spending'],
  given: ['diya', 'diye', 'di', 'given', 'gave', 'give', 'icanu', 'ichanu', 'icharu'],
  owe: ['owe', 'owes', 'owed', 'due', 'dues', 'pending', 'baki', 'bakaya', 'udhar', 'credit', 'apu'],
  total: ['kul', 'total', 'sab', 'sabka', 'sabhi', 'outstanding', 'market', 'motam', 'mottam', 'all', 'overall'],
  count: ['grahak', 'customer', 'customers', 'bil', 'bills', 'log', 'kharidar', 'kastamar', 'kastamarlu', 'bilulu', 'transactions', 'orders'],
  collected: ['aya', 'ayi', 'aye', 'collected', 'received', 'mila', 'mile', 'vachindi', 'vachchindi', 'came'],
  stockq: ['bacha', 'bachi', 'bache', 'left', 'stock', 'remaining', 'undi', 'unadi', 'unayi', 'have', 'available', 'pada'],
  price: ['dam', 'price', 'prices', 'rate', 'bhav', 'kimat', 'kimmat', 'dhara', 'cost', 'mrp'],
  expiry: ['expire', 'expiry', 'expiring', 'expired', 'ekspayar', 'eksapayar', 'ekspair', 'kharab', 'expair', 'saduta'],
  top: ['sabse', 'jyada', 'most', 'top', 'best', 'ekuva', 'highest', 'maximum', 'popular'],
  health: ['health', 'score', 'halat', 'performance', 'progress', 'helt', 'skor'],
  shop: ['dukan', 'shop', 'business', 'dhanda', 'vyapar', 'vyaparam', 'kirana', 'chal', 'chalu', 'store', 'doing', 'going'],
  how: ['kaisa', 'kaisi', 'kaise', 'how', 'ela', 'elagundi'],
  help: ['help', 'madad', 'sahayata', 'sahayam', 'commands', 'examples', 'bol', 'bolu', 'say', 'chepagalanu', 'samajh'],
  greet: ['namaste', 'namaskar', 'namaskaram', 'hello', 'hi', 'hey', 'ram', 'pranam'],
  // periods
  today: ['aj', 'today', 'ivala', 'iroju', 'eroju', 'abhi', 'now', 'todays'],
  yesterday: ['kal', 'yesterday', 'ninna', 'yesterdays'],
  week: ['hafta', 'hafte', 'week', 'weekly', 'saptah', 'varam', 'vara'],
  month: ['mahina', 'mahine', 'month', 'monthly', 'nela', 'masam'],
  remind: ['yad', 'remind', 'reminder', 'gurtu', 'message'],
  close: ['band', 'close', 'closing', 'hisab', 'summary', 'museyi', 'mugimpu'],
  tips: ['salah', 'advice', 'tip', 'tips', 'suggestion', 'salaha', 'sujhav', 'tyohar', 'festival', 'pandaga'],
  honorific: ['ji', 'garu', 'gari', 'gariki', 'saab', 'sahab', 'bhai', 'didi', 'madam', 'anna', 'akka']
};

const EXPENSE_CATEGORIES = [
  { category: 'Electricity', words: ['bijali', 'bijli', 'current', 'electricity', 'light'] },
  { category: 'Rent', words: ['kiraya', 'rent', 'adde'] },
  { category: 'Salary', words: ['salary', 'tankha', 'jitam'] },
  { category: 'Transport', words: ['transport', 'auto', 'gadi', 'petrol', 'diesel'] }
];

// Local names for common kirana items. 'match' links an entry to an
// inventory item whose name contains that text.
const ITEM_LEXICON = [
  { match: 'sugar', hi: 'चीनी', te: 'చక్కెర', aliases: ['sugar', 'chini', 'shakar', 'chakera', 'panchadara'] },
  { match: 'atta', hi: 'आटा', te: 'గోధుమ పిండి', aliases: ['atta', 'ata', 'flour', 'gehun', 'godhuma', 'pindi'] },
  { match: 'rice', hi: 'चावल', te: 'బియ్యం', aliases: ['rice', 'chaval', 'biyam', 'biyyam', 'basmati'] },
  { match: 'toor dal', hi: 'तूर दाल', te: 'కంది పప్పు', aliases: ['toor', 'tur', 'arhar', 'kandi', 'dal', 'pappu'] },
  { match: 'mustard oil', hi: 'सरसों तेल', te: 'ఆవ నూనె', aliases: ['sarson', 'mustard'] },
  { match: 'sunflower oil', hi: 'तेल', te: 'నూనె', aliases: ['oil', 'tel', 'nune', 'sunflower', 'refined'] },
  { match: 'amul milk', hi: 'अमूल दूध', te: 'అమూల్ పాలు', aliases: ['milk', 'dudh', 'amul', 'palu', 'pala'] },
  { match: 'bread', hi: 'ब्रेड', te: 'బ్రెడ్', aliases: ['bread', 'bred', 'pav roti'] },
  { match: 'eggs', hi: 'अंडे', te: 'గుడ్లు', aliases: ['egg', 'eggs', 'ande', 'anda', 'gudlu', 'guddu'] },
  { match: 'salt', hi: 'नमक', te: 'ఉప్పు', aliases: ['salt', 'namak', 'upu'] },
  { match: 'tea', hi: 'चाय पत्ती', te: 'టీ పొడి', aliases: ['tea', 'chai', 'chay', 'pati', 'ti'] },
  { match: 'parle-g', hi: 'पारले जी', te: 'పార్లే జి', aliases: ['parle', 'biscuit', 'biskut', 'biskit'] },
  { match: 'maggi', hi: 'मैगी', te: 'మ్యాగీ', aliases: ['magi', 'maggi', 'maigi', 'noodles'] },
  { match: 'soap', hi: 'साबुन', te: 'సబ్బు', aliases: ['soap', 'sabun', 'sabu'] },
  { match: 'detergent', hi: 'सर्फ', te: 'సర్ఫ్', aliases: ['detergent', 'surf', 'sarf', 'washing'] },
  { match: 'onion', hi: 'प्याज़', te: 'ఉల్లిపాయ', aliases: ['onion', 'pyaj', 'piyaj', 'ulipaya', 'ulligadda'] },
  { match: 'potato', hi: 'आलू', te: 'బంగాళదుంప', aliases: ['potato', 'alu', 'bangaladumpa', 'aloo'] },
  { match: 'tomato', hi: 'टमाटर', te: 'టమాటా', aliases: ['tomato', 'tamatar', 'tamata'] },
  { match: 'jaggery', hi: 'गुड़', te: 'బెల్లం', aliases: ['jaggery', 'gud', 'gur', 'belam'] },
  { match: 'sesame', hi: 'तिल', te: 'నువ్వులు', aliases: ['sesame', 'til', 'nuvulu'] },
  { match: 'ghee', hi: 'घी', te: 'నెయ్యి', aliases: ['ghee', 'ghi', 'neyi'] },
  { match: 'besan', hi: 'बेसन', te: 'శనగ పిండి', aliases: ['besan', 'senaga', 'shanaga'] },
  { match: 'poha', hi: 'पोहा', te: 'అటుకులు', aliases: ['poha', 'atukulu', 'chivda'] },
  { match: 'turmeric', hi: 'हल्दी', te: 'పసుపు', aliases: ['turmeric', 'haldi', 'pasupu'] }
];

const ALL_SPECIAL = new Set(
  [...Object.values(KEYWORDS).flat(), ...Object.values(UNIT_WORDS).flat(),
    ...Object.values(NUMBER_WORDS).flat(), ...Object.values(MULTIPLIERS).flat(),
    'aur', 'or', 'and', 'ka', 'ki', 'ke', 'ko', 'se', 'me', 'men', 'mein', 'diya', 'di', 'de', 'do', 'hai', 'hua',
    'karo', 'kar', 'ek', 'the', 'to', 'for', 'of', 'a', 'add', 'sell', 'sold', 'becho', 'bika', 'mariyu', 'inka', 'aj', 'today']
    .map(phonetic)
);

function hasKeyword(keys, group) {
  const words = KEYWORDS[group].map(phonetic);
  return keys.some(k => words.includes(k) || words.some(w => w.length >= 5 && k.startsWith(w)));
}

// ---------- Tokenising ----------

function tokenize(text) {
  const cleaned = String(text || '')
    .replace(/[०-९]/g, d => String('०१२३४५६७८९'.indexOf(d)))
    .replace(/[౦-౯]/g, d => String('౦౧౨౩౪౫౬౭౮౯'.indexOf(d)))
    .replace(/(\d),(\d)/g, '$1$2')
    .replace(/(\d)\s*(kg|g|ml|l)\b/gi, '$1 $2')
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\d.\s-]/gu, ' ');
  return cleaned.split(/[\s-]+/).filter(Boolean).map(raw => {
    const latin = transliterateWord(raw);
    return { raw, latin, key: phonetic(latin) };
  });
}

function readNumber(tokens, i) {
  const t = tokens[i];
  if (!t) return null;
  let value = null;
  if (/^\d+(\.\d+)?$/.test(t.latin)) value = parseFloat(t.latin);
  else {
    for (const [n, words] of Object.entries(NUMBER_WORDS)) {
      if (words.map(phonetic).includes(t.key)) { value = parseFloat(n); break; }
    }
  }
  if (value === null) {
    for (const [m, words] of Object.entries(MULTIPLIERS)) {
      if (words.map(phonetic).includes(t.key)) return { value: parseFloat(m), length: 1 };
    }
    return null;
  }
  const next = tokens[i + 1];
  if (next) {
    for (const [m, words] of Object.entries(MULTIPLIERS)) {
      if (words.map(phonetic).includes(next.key)) return { value: value * parseFloat(m), length: 2 };
    }
  }
  return { value, length: 1 };
}

function readUnit(token) {
  if (!token) return null;
  for (const [unit, words] of Object.entries(UNIT_WORDS)) {
    if (words.map(phonetic).includes(token.key)) return unit;
  }
  return null;
}

// ---------- Item and customer matching ----------

function buildItemIndex(inventory) {
  return inventory.map(inv => {
    const name = inv.item_name.toLowerCase();
    const lex = ITEM_LEXICON.find(l => name.includes(l.match));
    const aliases = new Set(name.split(/[\s()-]+/).filter(w => w.length > 2).map(phonetic));
    aliases.add(phonetic(name.replace(/\s+/g, '')));
    if (lex) lex.aliases.forEach(a => aliases.add(phonetic(a.replace(/\s+/g, ''))));
    return { inv, lex, aliases: [...aliases] };
  });
}

// Returns ranked candidates for one token: [{entry, score}]
function matchItemToken(token, index) {
  if (!token || token.key.length < 2 || /^\d/.test(token.key)) return [];
  const scored = index.map(entry => {
    let best = 0;
    for (const a of entry.aliases) {
      const short = Math.min(token.key.length, a.length) <= 4;
      const s = short ? (token.key === a ? 1 : 0) : similarity(token.key, a);
      if (s > best) best = s;
    }
    return { entry, score: best };
  }).filter(s => s.score >= 0.8).sort((a, b) => b.score - a.score);
  return scored;
}

function findCustomer(tokens, customers) {
  const keys = tokens.map(t => t.key);
  const honor = KEYWORDS.honorific.map(phonetic);
  // 1. Existing customer whose first name appears in the sentence
  let best = null;
  for (const c of customers) {
    const first = phonetic(transliterateWord(c.name.toLowerCase().split(/\s+/)[0]));
    tokens.forEach(t => {
      const s = t.key.length >= 3 ? similarity(t.key, first) : 0;
      if (s >= 0.8 && (!best || s > best.score)) best = { customer: c, score: s, name: c.name };
    });
  }
  if (best) return best;
  // 2. New name: the word before "ji" / "garu" / "gariki"
  for (let i = 1; i < keys.length; i++) {
    if (honor.includes(keys[i]) || keys[i].endsWith('gariki')) {
      const prev = tokens[i - 1].latin;
      if (prev && !ALL_SPECIAL.has(tokens[i - 1].key) && !/^\d/.test(prev)) {
        const pretty = prev.charAt(0).toUpperCase() + prev.slice(1);
        return { customer: null, score: 0, name: `${pretty} ${keys[i] === 'ji' ? 'ji' : 'garu'}` };
      }
    }
  }
  return null;
}

// ---------- Main parse ----------

/**
 * parseUtterance(text, { inventory, customers })
 * -> { intent, items:[{inventory, qty, unit, candidates}], unknownItems:[name],
 *      customer, payment, amount, category, tokens }
 */
function parseUtterance(text, { inventory = [], customers = [] } = {}) {
  const tokens = tokenize(text);
  const keys = tokens.map(t => t.key);
  const index = buildItemIndex(inventory);
  const result = { tokens, items: [], unknownItems: [], ambiguous: null, numbers: [] };

  // Numbers and units with positions
  const quantities = [];
  for (let i = 0; i < tokens.length; i++) {
    const num = readNumber(tokens, i);
    if (num) {
      const unit = readUnit(tokens[i + num.length]);
      quantities.push({ pos: i, value: num.value, unit, end: i + num.length + (unit ? 1 : 0), used: false });
      result.numbers.push(num.value);
      i += num.length - 1 + (unit ? 1 : 0);
    }
  }

  // Items with positions
  const itemHits = [];
  tokens.forEach((t, i) => {
    if (ALL_SPECIAL.has(t.key)) return;
    const cands = matchItemToken(t, index);
    if (!cands.length) return;
    const tied = cands.filter(c => cands[0].score - c.score < 0.05);
    const prevHit = itemHits[itemHits.length - 1];
    // Next word refines the previous one: "toor dal", "amul doodh"
    if (prevHit && prevHit.pos === i - 1 && prevHit.tied.some(c => c.entry === cands[0].entry)) {
      const keep = tied.filter(c => prevHit.tied.some(p => p.entry === c.entry));
      Object.assign(prevHit, { pos: i, entry: keep[0].entry, tied: keep });
      return;
    }
    itemHits.push({ start: i, pos: i, entry: cands[0].entry, tied });
  });

  // Attach the nearest unused quantity (prefer the one just before the item)
  for (const hit of itemHits) {
    let q = quantities.filter(x => !x.used && x.end <= hit.start && hit.start - x.end <= 2).pop();
    if (!q) q = quantities.find(x => !x.used && x.pos > hit.pos && x.pos - hit.pos <= 2);
    if (q) q.used = true;
    let qty = q ? q.value : 1;
    let unit = q ? q.unit : null;
    if (unit === 'gram') { qty = qty / 1000; unit = 'kg'; }
    if (unit === 'ml') { qty = qty / 1000; unit = 'litre'; }
    if (hit.tied.length > 1) {
      result.ambiguous = { options: [hit.tied[0].entry.inv, hit.tied[1].entry.inv], qty };
    }
    result.items.push({ inventory: hit.entry.inv, lex: hit.entry.lex, qty, unit, assumedQty: !q });
  }

  // A quantity with a unit but no known item next to it: unknown product
  for (const q of quantities.filter(x => !x.used && x.unit)) {
    const after = tokens[q.end];
    if (after && !ALL_SPECIAL.has(after.key) && !/^\d/.test(after.key)) result.unknownItems.push({ name: after.latin, qty: q.value, unit: q.unit });
  }

  result.customer = findCustomer(tokens, customers);
  result.payment = hasKeyword(keys, 'credit') ? 'Credit' : hasKeyword(keys, 'upi') ? 'UPI' : hasKeyword(keys, 'cash') ? 'Cash' : null;
  const unusedNumbers = quantities.filter(x => !x.used).map(x => x.value);
  result.amount = unusedNumbers.length ? Math.max(...unusedNumbers) : null;
  const cat = EXPENSE_CATEGORIES.find(c => c.words.map(phonetic).some(w => keys.includes(w)));
  result.category = cat ? cat.category : 'Other';

  // ---- Is this a question, and about what? ----
  const has = group => hasKeyword(keys, group);
  const anyKey = list => list.map(phonetic).some(w => keys.includes(w));
  const isQuestion = has('question') || /[?？]/.test(String(text));
  const noItems = !result.items.length && !result.unknownItems.length;
  const knownCustomer = result.customer && result.customer.customer;
  result.question = {
    period: has('yesterday') ? 'yesterday' : has('week') ? 'week' : has('month') ? 'month' : 'today',
    periodGiven: has('today') || has('yesterday') || has('week') || has('month')
  };
  const askWho = anyKey(['kiska', 'kisaka', 'kiske', 'kiski', 'kaun', 'who', 'whose', 'list', 'evaru', 'kis', 'sabka', 'sabke']);
  const askHowMany = anyKey(['kitne', 'kitane', 'enni', 'many']);
  const priceAsk = has('price') || (anyKey(['kitne', 'kitane', 'kitna', 'kitana']) && anyKey(['ka', 'ki']) && !has('stockq'));
  let topic = null;
  if (has('expiry')) topic = 'expiring';
  else if (has('low')) topic = 'low_stock';
  else if (has('top') && !has('owe') && (has('sales') || isQuestion)) topic = 'top_selling';
  else if (has('health') || (has('how') && has('shop'))) topic = 'health';
  else if (knownCustomer && (has('owe') || isQuestion) && noItems) topic = 'customer_balance';
  else if (has('owe') && noItems && (isQuestion || has('given') || has('total') || askWho)) {
    topic = has('given') ? 'credit_given' : (askWho || result.amount) && !has('total') ? 'dues_list' : 'credit_total';
  }
  else if (has('count') && (askHowMany || isQuestion)) topic = 'count';
  else if ((has('cash') || has('upi')) && (has('collected') || isQuestion) && noItems) topic = 'cash';
  else if (result.items.length && priceAsk) topic = 'price';
  else if (result.items.length && (isQuestion || (has('stockq') && result.items.every(i => i.assumedQty)))) topic = 'stock';
  else if (has('profit')) topic = 'profit';
  else if (has('spend')) topic = 'expenses';
  else if (has('sales')) topic = 'sales';
  result.question.topic = topic;
  // A topic is a question unless it reads like a command: items with quantities, or an expense with an amount
  const commandLike = (!noItems && !isQuestion && !['price', 'stock', 'low_stock', 'top_selling', 'expiring'].includes(topic)) ||
    (topic === 'expenses' && result.amount && !isQuestion);

  // Intent, most specific first
  const only = keys.length <= 3;
  if (only && hasKeyword(keys, 'confirm') && !result.items.length) result.intent = 'confirm';
  else if (only && hasKeyword(keys, 'cancel') && !result.items.length) result.intent = 'cancel';
  else if (keys.length <= 3 && has('greet') && noItems && !topic) result.intent = 'greet';
  else if (has('help') && noItems && !topic && (isQuestion || keys.length <= 4)) result.intent = 'help';
  else if (has('close') && noItems) result.intent = 'close_day';
  else if (has('tips') && noItems) result.intent = 'tips';
  else if (has('remind') && result.customer) result.intent = 'remind';
  else if (topic && !commandLike) result.intent = 'question';
  else if (isQuestion && noItems) result.intent = 'question_unknown';
  else if ((hasKeyword(keys, 'expense') || has('spend')) && result.amount && noItems) result.intent = 'expense';
  else if (hasKeyword(keys, 'stock_in') && (result.items.length || result.unknownItems.length)) result.intent = 'stock_in';
  else if (result.items.length || result.unknownItems.length) result.intent = 'sale';
  else if (!only && hasKeyword(keys, 'confirm')) result.intent = 'confirm';
  else if (result.payment && keys.length <= 3) result.intent = 'payment_only';
  else if (result.numbers.length && keys.length <= 3) result.intent = 'number_only';
  else result.intent = 'unknown';

  return result;
}

module.exports = { parseUtterance, tokenize, transliterateWord, phonetic, similarity, ITEM_LEXICON };
