require('dotenv').config();

const db = require('./config/db/conexion');
const express = require('express');
const cors = require('cors');
const path = require('path');
const PORT = Number(process.env.PORT) || 3000;
const cookieParser = require('cookie-parser');
const app = express();
app.use(express.json({ limit: '8mb' }));
app.use('/uploads/torneos', express.static(path.join(__dirname, '../public/torneos'), { index: false, dotfiles: 'deny' }));
app.use(cookieParser());
const allowedFrontendOrigins = new Set(
    (process.env.CORS_ALLOWED_ORIGINS || 'https://solverankbackend.vercel.app/')
        .split(',')
        .map((origin) => origin.trim().replace(/\/$/, ''))
        .filter(Boolean)
);
if (process.env.NODE_ENV !== 'production') {
    allowedFrontendOrigins.add('http://localhost:5173');
    allowedFrontendOrigins.add('http://127.0.0.1:5173');
}

app.use(cors({
    origin: (origin, callback) => {
        if (!origin || allowedFrontendOrigins.has(origin)) return callback(null, true);
        return callback(new Error('Origen no permitido por CORS'));
    },
    credentials: true
}));



const authRoutes = require('./rutas/authRutas');
const rutas = require('./rutas/rutas');



//endpoint para saber si el server esta corriendo
app.get('/salud', (req, res) => {
  res.send('¡Hola mundo con Express!');
});

app.get('/saluddb', async (req, res) => {
    try {
        await db.query('SELECT 1');

        res.json({
            mensaje: 'Conexión a MySQL correcta'
        });
    } catch (error) {
        console.error('Error al conectar con MySQL:', error.message);

        res.status(500).json({
            mensaje: 'No se pudo conectar con la base de datos'
        });
    }
});

app.use('/api', rutas);
app.use('/api/auth', authRoutes);

app.listen(PORT, () => {
  console.log(`Servidor escuchando en http://localhost:${PORT}`);
});
