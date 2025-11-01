// Import required modules
require('dotenv').config();
const express = require('express');
const session = require('express-session');
const flash = require('express-flash');
const path = require('path');
const db = require('./config/db'); // Database connection

// Import routes
const authRoutes = require('./routes/auth');
const adminRoutes = require('./routes/admin');
const appRoutes = require('./routes/app');

// Initialize Express app
const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public'))); // Serve static files (CSS, JS)

// Set EJS as the view engine
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

// Express Session
app.use(session({
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: { maxAge: 10 * 60 * 1000 } // 10 minutes
}));

// Flash messages
app.use(flash());

// Make user session available in all templates (views)
app.use((req, res, next) => {
    res.locals.user = req.session.user;
    res.locals.error_messages = req.flash('error');
    res.locals.success_messages = req.flash('success');
    next();
});

// --- ROUTES ---
app.use('/', authRoutes); // Login, Logout
app.use('/admin', adminRoutes); // Admin-only routes
app.use('/', appRoutes); // General app routes (Dashboard, Transactions, Reports)

// Start the server
app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
});