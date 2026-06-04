// ─────────────────────────────────────────────
// CasaViva Mini Backend
// Handles: Talk to Expert + Book a Visit forms
// Run: node server.js
// ─────────────────────────────────────────────

const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");

const app = express();
app.use(express.json());
app.use(cors());
require('dotenv').config();


// ─── Connect to MongoDB ───────────────────────
mongoose.connect(process.env.MONGO_URL)
  .then(() => console.log("✅ MongoDB Connected"))
  .catch((err) => console.log("❌ DB Error:", err));

// ─────────────────────────────────────────────
// SCHEMAS
// ─────────────────────────────────────────────

// Talk to Expert Schema
const expertSchema = new mongoose.Schema({
  name:         { type: String, required: true },
  phone:        { type: String, required: true },
  preferredCity:{ type: String, default: "" },
  budget:       { type: String, default: "" },
  submittedAt:  { type: Date,   default: Date.now },
  status:       { type: String, default: "New" },   // New / Called / Converted
});

// Book a Visit Schema
const visitSchema = new mongoose.Schema({
  // Customer details
  name:         { type: String, required: true },
  phone:        { type: String, required: true },
  email:        { type: String, default: "" },

  // Property details
  propertyName: { type: String, required: true },
  propertyCity: { type: String, default: "" },
  propertyPrice:{ type: String, default: "" },

  // Visit details
  visitDate:    { type: String, required: true },
  visitTime:    { type: String, required: true },
  visitType:    { type: String, default: "In-Person" }, // In-Person / Virtual / Self-Guided
  agentName:    { type: String, default: "" },
  message:      { type: String, default: "" },

  // CRM fields (agent fills these after visit)
  status:       { type: String, default: "Pending" }, // Pending / Confirmed / Completed / Cancelled
  agentNotes:   { type: String, default: "" },
  outcome:      { type: String, default: "" },        // Interested / Not Interested / Deal Closed

  submittedAt:  { type: Date, default: Date.now },
});

const Expert = mongoose.model("Expert", expertSchema);
const Visit  = mongoose.model("Visit",  visitSchema);

// ─────────────────────────────────────────────
// ROUTES — TALK TO EXPERT
// ─────────────────────────────────────────────

// POST — Submit "Talk to Expert" form (from website)
app.post("/api/expert", async (req, res) => {
  try {
    const { name, phone, preferredCity, budget } = req.body;

    if (!name || !phone) {
      return res.status(400).json({ success: false, message: "Name and phone are required" });
    }

    const expert = await Expert.create({ name, phone, preferredCity, budget });

    res.status(201).json({
      success: true,
      message: "Thank you! Our expert will call you within 24 hours.",
      data: expert,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET — CRM fetches all expert consultation requests
app.get("/api/expert", async (req, res) => {
  try {
    const { status } = req.query;
    const query = status ? { status } : {};

    const experts = await Expert.find(query).sort({ submittedAt: -1 });

    res.json({ success: true, count: experts.length, data: experts });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// PATCH — CRM updates the status of a consultation request
app.patch("/api/expert/:id", async (req, res) => {
  try {
    const expert = await Expert.findByIdAndUpdate(
      req.params.id,
      { status: req.body.status },
      { new: true }
    );

    if (!expert) {
      return res.status(404).json({ success: false, message: "Record not found" });
    }

    res.json({ success: true, message: "Status updated", data: expert });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ─────────────────────────────────────────────
// ROUTES — BOOK A VISIT
// ─────────────────────────────────────────────

// POST — Submit "Book a Visit" form (from website)
app.post("/api/visits", async (req, res) => {
  try {
    const { name, phone, email, propertyName, propertyCity, propertyPrice,
            visitDate, visitTime, visitType, agentName, message } = req.body;

    if (!name || !phone || !propertyName || !visitDate || !visitTime) {
      return res.status(400).json({
        success: false,
        message: "Name, phone, property, date and time are required",
      });
    }

    const visit = await Visit.create({
      name, phone, email,
      propertyName, propertyCity, propertyPrice,
      visitDate, visitTime, visitType, agentName, message,
    });

    res.status(201).json({
      success: true,
      message: "Visit booked! We will confirm shortly.",
      bookingRef: visit._id,
      data: visit,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET — CRM fetches all visit bookings
app.get("/api/visits", async (req, res) => {
  try {
    const { status, agentName, visitDate } = req.query;
    const query = {};

    if (status)    query.status    = status;
    if (agentName) query.agentName = agentName;
    if (visitDate) query.visitDate = visitDate;

    const visits = await Visit.find(query).sort({ visitDate: 1, visitTime: 1 });

    res.json({ success: true, count: visits.length, data: visits });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET — CRM fetches a single visit booking by ID
app.get("/api/visits/:id", async (req, res) => {
  try {
    const visit = await Visit.findById(req.params.id);

    if (!visit) {
      return res.status(404).json({ success: false, message: "Booking not found" });
    }

    res.json({ success: true, data: visit });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// PATCH — CRM agent updates visit status, notes, and outcome
app.patch("/api/visits/:id", async (req, res) => {
  try {
    const { status, agentNotes, outcome } = req.body;

    const visit = await Visit.findByIdAndUpdate(
      req.params.id,
      { status, agentNotes, outcome },
      { new: true }
    );

    if (!visit) {
      return res.status(404).json({ success: false, message: "Booking not found" });
    }

    res.json({ success: true, message: "Booking updated", data: visit });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ─────────────────────────────────────────────
// HEALTH CHECK
// ─────────────────────────────────────────────
app.get("/", (req, res) => {
  res.json({ message: "CasaViva Mini Server is running ✅" });
});

// ─────────────────────────────────────────────
// START SERVER
// ─────────────────────────────────────────────
app.listen(5000, () => {
  console.log("🚀 Server running at http://localhost:5000");
});
