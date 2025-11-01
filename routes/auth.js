const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const db = require('../config/db');

// GET / (Login Page)


router.get('/', (req, res) => {
    if (req.session.user) {
        return res.redirect('/dashboard');
    }
    res.render('index', { title: 'Login' });
});

// POST /login
router.post('/login', async (req, res) => {
    const { username, password } = req.body;
    
    try {
        const [rows] = await db.execute('SELECT * FROM users WHERE username = ?', [username]);

        if (rows.length === 0) {
            req.flash('error', 'enter correct username or password.');
            return res.redirect('/');
        }

        const user = rows[0];
        
        const isMatch = password==user.password;

        if (!isMatch) {
            req.flash('error', 'Invalid username or password.');
            return res.redirect('/');
        }

        // Store user in session
        req.session.user = {
            id: user.id,
            username: user.username,
            role: user.role
        };

        res.redirect('/dashboard');

    } catch (err) {
        console.error(err);
        req.flash('error', 'An error occurred. Please try again.');
        res.redirect('/');
    }
});

// GET /logout
router.get('/logout', (req, res) => {
    req.session.destroy(err => {
        if (err) {
            return res.redirect('/dashboard');
        }
        res.clearCookie('connect.sid');
        res.redirect('/');
    });
});

module.exports = router;