require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const app = express();
app.use(cors({ origin: process.env.FRONTEND_URL || '*' }));
app.use(express.json({ limit: '100kb' }));

mongoose.connect(process.env.MONGO_URI, { family: 4, serverSelectionTimeoutMS: 15000 })
  .then(() => console.log('MongoDB connected'))
  .catch(e => console.log(e));

const S = (o) => new mongoose.Schema(o, { timestamps: true });
const Test = mongoose.model('Test', S({ name: String, category: String, price: Number, sample: String, reportTime: String }));
const Booking = mongoose.model('Booking', S({ name: String, phone: String, address: String, type: String, date: String, slot: String, tests: String, status: { type: String, default: 'new' } }));
const Report = mongoose.model('Report', S({ reportId: String, phone: String, patientName: String, url: String }));
const Enquiry = mongoose.model('Enquiry', S({ name: String, phone: String, message: String }));

const admin = (req, res, next) =>
  req.headers['x-admin-key'] && req.headers['x-admin-key'] === process.env.ADMIN_KEY
    ? next() : res.status(401).json({ error: 'Not allowed' });
const wrap = fn => (req, res) => fn(req, res).catch(e => res.status(500).json({ error: e.message }));
const pick = (o, keys) => Object.fromEntries(keys.map(k => [k, String(o[k] ?? '').slice(0, 500)]));

app.get('/', (req, res) => res.send('Aryan Diagnostic backend is running'));

// Public
app.get('/api/tests', wrap(async (req, res) => res.json(await Test.find().sort({ category: 1, name: 1 }))));
app.post('/api/bookings', wrap(async (req, res) => {
  const d = pick(req.body, ['name', 'phone', 'address', 'type', 'date', 'slot', 'tests']);
  if (!d.name || !/^\d{10}$/.test(d.phone)) return res.status(400).json({ error: 'Naam aur 10 digit phone zaroori h' });
  res.json(await Booking.create(d));
}));
app.post('/api/enquiries', wrap(async (req, res) => {
  const d = pick(req.body, ['name', 'phone', 'message']);
  if (!d.name || !d.message) return res.status(400).json({ error: 'Naam aur message zaroori h' });
  res.json(await Enquiry.create(d));
}));
app.post('/api/reports/lookup', wrap(async (req, res) => {
  const { reportId, phone } = pick(req.body, ['reportId', 'phone']);
  const r = await Report.findOne({ reportId: reportId.trim().toUpperCase(), phone: phone.trim() });
  if (!r) return res.status(404).json({ error: 'Report nahi mili. Report ID aur phone check karo.' });
  res.json({ patientName: r.patientName, url: r.url });
}));

// Admin
app.get('/api/admin/bookings', admin, wrap(async (req, res) => res.json(await Booking.find().sort({ createdAt: -1 }).limit(200))));
app.patch('/api/admin/bookings/:id', admin, wrap(async (req, res) =>
  res.json(await Booking.findByIdAndUpdate(req.params.id, { status: String(req.body.status).slice(0, 20) }, { new: true }))));
app.get('/api/admin/enquiries', admin, wrap(async (req, res) => res.json(await Enquiry.find().sort({ createdAt: -1 }).limit(200))));
app.post('/api/admin/tests', admin, wrap(async (req, res) => {
  const d = pick(req.body, ['name', 'category', 'sample', 'reportTime']);
  res.json(await Test.create({ ...d, price: Number(req.body.price) || 0 }));
}));
app.delete('/api/admin/tests/:id', admin, wrap(async (req, res) => res.json(await Test.findByIdAndDelete(req.params.id))));
app.post('/api/admin/reports', admin, wrap(async (req, res) => {
  const d = pick(req.body, ['reportId', 'phone', 'patientName', 'url']);
  d.reportId = d.reportId.trim().toUpperCase();
  res.json(await Report.create(d));
}));

app.listen(process.env.PORT || 5000, () => console.log('Server started'));
