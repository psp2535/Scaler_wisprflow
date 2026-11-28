/**
 * Creates a ready-to-try demo kirana shop (only when SEED_DEMO=true).
 * Login: phone 9000000001, password demo1234
 */
const User = require('../models/User');
const Inventory = require('../models/Inventory');
const Customer = require('../models/Customer');
const Sale = require('../models/Sale');
const Expense = require('../models/Expense');

const DEMO_PHONE = '9000000001';
const DEMO_PASSWORD = 'demo1234';

const day = n => { const d = new Date(); d.setDate(d.getDate() + n); return d; };

// [name, unit, stock, min, cost, selling, category, expiry in days or null]
const ITEMS = [
  ['Sugar', 'kg', 40, 10, 40, 45, 'Grains & Pulses'],
  ['Atta (Wheat Flour)', 'kg', 50, 10, 34, 40, 'Grains & Pulses'],
  ['Rice', 'kg', 60, 15, 48, 56, 'Grains & Pulses'],
  ['Toor Dal', 'kg', 25, 5, 125, 140, 'Grains & Pulses'],
  ['Mustard Oil', 'litre', 15, 4, 160, 180, 'Grains & Oils'],
  ['Sunflower Oil', 'litre', 20, 5, 140, 155, 'Grains & Oils'],
  ['Amul Milk 500ml', 'piece', 30, 10, 30, 33, 'Dairy', 2],
  ['Amul Gold Milk', 'piece', 12, 6, 33, 36, 'Dairy', 2],
  ['Bread', 'piece', 8, 4, 35, 40, 'Food & Beverages', 2],
  ['Eggs', 'piece', 90, 30, 6, 7, 'Dairy', 10],
  ['Salt', 'kg', 20, 5, 22, 28, 'Spices'],
  ['Tea Powder', 'kg', 6, 2, 420, 480, 'Beverages'],
  ['Parle-G Biscuit', 'piece', 48, 12, 8, 10, 'Snacks'],
  ['Maggi Noodles', 'piece', 36, 12, 12, 14, 'Snacks'],
  ['Soap', 'piece', 24, 6, 32, 38, 'Personal Care'],
  ['Detergent', 'kg', 10, 3, 95, 110, 'Cleaning'],
  ['Onion', 'kg', 25, 8, 28, 35, 'Veg & Fruits', 12],
  ['Potato', 'kg', 30, 8, 22, 28, 'Veg & Fruits', 15],
  ['Tomato', 'kg', 4, 6, 25, 32, 'Veg & Fruits', 4],
  ['Jaggery (Gud)', 'kg', 3, 5, 52, 62, 'Kitchen Essentials'],
  ['Sesame (Til)', 'kg', 2, 4, 150, 175, 'Kitchen Essentials'],
  ['Ghee', 'litre', 5, 2, 560, 620, 'Dairy'],
  ['Besan', 'kg', 10, 3, 80, 95, 'Grains & Pulses'],
  ['Poha', 'kg', 8, 3, 50, 60, 'Grains & Pulses'],
  ['Turmeric', 'kg', 3, 1, 220, 260, 'Spices']
];

const CUSTOMERS = [['Sharma ji', '9876500001', 1117], ['Ravi garu', '9876500002', 450], ['Fatima', '9876500003', 1600],
  ['Gupta ji', '9876500004', 300], ['Lakshmi garu', '9876500005', 820], ['Verma ji', '9876500006', 0]];

async function seedDemoShop() {
  if (process.env.SEED_DEMO !== 'true') return;
  try {
    if (await User.findOne({ phone: DEMO_PHONE })) return;
    const user = await User.create({ name: 'Demo Owner', phone: DEMO_PHONE, password: DEMO_PASSWORD, role: 'retailer', shop_name: 'Demo Kirana Store', upi_id: 'demokirana@upi' });
    const inv = await Inventory.insertMany(ITEMS.map(([item_name, unit, stock_qty, min_stock_level, cost_price, selling_price, category, exp]) => ({
      user_id: user._id, item_name, unit, stock_qty, min_stock_level, cost_price, selling_price, price_per_unit: selling_price, category,
      expiry_date: exp ? day(exp) : null
    })));
    await Customer.insertMany(CUSTOMERS.map(([name, phone, credit_balance]) => ({ user_id: user._id, name, phone, credit_balance })));

    // A week of past sales so profit, health score and festival tips have data
    const pick = n => inv.find(i => i.item_name.startsWith(n));
    const pattern = [['Rice', 5], ['Sugar', 3], ['Amul Milk', 6], ['Parle-G', 8], ['Jaggery', 1], ['Sesame', 0.5]];
    for (let d = -6; d <= 0; d++) {
      for (let k = 0; k < 3; k++) {
        const sale = new Sale({ user_id: user._id, payment_method: k === 2 ? 'Credit' : 'Cash', customer_name: k === 2 ? 'Gupta ji' : 'Walk-in Customer',
          items: pattern.slice(k, k + 3).map(([n, q]) => ({ item_name: pick(n).item_name, quantity: q, price_per_unit: pick(n).selling_price, cost_per_unit: pick(n).cost_price })) });
        await sale.save();
        // Raw driver update: Mongoose treats createdAt as immutable
        await Sale.collection.updateOne({ _id: sale._id }, { $set: { createdAt: day(d), date: day(d) } });
      }
    }
    const exp = await Expense.create({ user_id: user._id, amount: 600, category: 'Transport', description: 'Auto from mandi' });
    await Expense.collection.updateOne({ _id: exp._id }, { $set: { createdAt: day(-2), date: day(-2) } });
    console.log(`🧪 Demo shop ready: phone ${DEMO_PHONE}, password ${DEMO_PASSWORD}`);
  } catch (error) {
    console.error('Demo seed failed:', error.message);
  }
}

module.exports = { seedDemoShop, DEMO_PHONE, DEMO_PASSWORD };
