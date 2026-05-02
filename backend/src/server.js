const express = require('express');
const { Pool } = require('pg');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');

const app = express();
const PORT = process.env.PORT || 5000;

// Middleware
app.use(helmet());
app.use(cors({ origin: process.env.FRONTEND_URL || '*' }));
app.use(express.json());
app.use(morgan('combined'));

// Database connection pool
const pool = new Pool({
  host: process.env.DB_HOST || 'postgres-service',
  port: process.env.DB_PORT || 5432,
  database: process.env.DB_NAME || 'hospitaldb',
  user: process.env.DB_USER || 'hospitaluser',
  password: process.env.DB_PASSWORD || 'hospitalpass',
  max: 20,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 2000,
});

// Initialize DB tables
async function initDB() {
  const client = await pool.connect();
  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS patients (
        id SERIAL PRIMARY KEY,
        name VARCHAR(100) NOT NULL,
        age INTEGER NOT NULL,
        gender VARCHAR(10) NOT NULL,
        phone VARCHAR(20),
        email VARCHAR(100),
        address TEXT,
        blood_group VARCHAR(5),
        created_at TIMESTAMP DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS doctors (
        id SERIAL PRIMARY KEY,
        name VARCHAR(100) NOT NULL,
        specialization VARCHAR(100) NOT NULL,
        phone VARCHAR(20),
        email VARCHAR(100),
        availability VARCHAR(50) DEFAULT 'Available',
        created_at TIMESTAMP DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS appointments (
        id SERIAL PRIMARY KEY,
        patient_id INTEGER REFERENCES patients(id) ON DELETE CASCADE,
        doctor_id INTEGER REFERENCES doctors(id) ON DELETE CASCADE,
        appointment_date DATE NOT NULL,
        appointment_time TIME NOT NULL,
        status VARCHAR(20) DEFAULT 'Scheduled',
        notes TEXT,
        created_at TIMESTAMP DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS departments (
        id SERIAL PRIMARY KEY,
        name VARCHAR(100) NOT NULL,
        head_doctor VARCHAR(100),
        capacity INTEGER DEFAULT 0,
        current_patients INTEGER DEFAULT 0
      );
    `);

    // Seed data if empty
    const { rows } = await client.query('SELECT COUNT(*) FROM doctors');
    if (parseInt(rows[0].count) === 0) {
      await client.query(`
        INSERT INTO departments (name, head_doctor, capacity, current_patients) VALUES
          ('Cardiology', 'Dr. Arjun Sharma', 50, 32),
          ('Neurology', 'Dr. Priya Reddy', 40, 28),
          ('Orthopedics', 'Dr. Vikram Singh', 45, 19),
          ('Pediatrics', 'Dr. Sunita Rao', 60, 41),
          ('Emergency', 'Dr. Kiran Kumar', 30, 22);

        INSERT INTO doctors (name, specialization, phone, email, availability) VALUES
          ('Dr. Arjun Sharma', 'Cardiologist', '9876543210', 'arjun@hospital.com', 'Available'),
          ('Dr. Priya Reddy', 'Neurologist', '9876543211', 'priya@hospital.com', 'Available'),
          ('Dr. Vikram Singh', 'Orthopedic', '9876543212', 'vikram@hospital.com', 'Busy'),
          ('Dr. Sunita Rao', 'Pediatrician', '9876543213', 'sunita@hospital.com', 'Available'),
          ('Dr. Kiran Kumar', 'Emergency Physician', '9876543214', 'kiran@hospital.com', 'Available');

        INSERT INTO patients (name, age, gender, phone, email, blood_group) VALUES
          ('Ramesh Patel', 45, 'Male', '9123456789', 'ramesh@gmail.com', 'O+'),
          ('Suman Devi', 32, 'Female', '9123456790', 'suman@gmail.com', 'A+'),
          ('Manoj Kumar', 58, 'Male', '9123456791', 'manoj@gmail.com', 'B+'),
          ('Lakshmi Nair', 28, 'Female', '9123456792', 'lakshmi@gmail.com', 'AB+'),
          ('Anil Gupta', 67, 'Male', '9123456793', 'anil@gmail.com', 'O-');
      `);
    }
    console.log('✅ Database initialized successfully');
  } catch (err) {
    console.error('❌ DB Init Error:', err.message);
  } finally {
    client.release();
  }
}

// Health check
app.get('/health', (req, res) => res.json({ status: 'healthy', timestamp: new Date() }));
app.get('/api/health', (req, res) => res.json({ status: 'healthy', service: 'hospital-backend', timestamp: new Date() }));

// PATIENTS API
app.get('/api/patients', async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM patients ORDER BY created_at DESC');
    res.json(result.rows);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.post('/api/patients', async (req, res) => {
  const { name, age, gender, phone, email, address, blood_group } = req.body;
  try {
    const result = await pool.query(
      'INSERT INTO patients (name, age, gender, phone, email, address, blood_group) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *',
      [name, age, gender, phone, email, address, blood_group]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.put('/api/patients/:id', async (req, res) => {
  const { name, age, gender, phone, email, address, blood_group } = req.body;
  try {
    const result = await pool.query(
      'UPDATE patients SET name=$1, age=$2, gender=$3, phone=$4, email=$5, address=$6, blood_group=$7 WHERE id=$8 RETURNING *',
      [name, age, gender, phone, email, address, blood_group, req.params.id]
    );
    res.json(result.rows[0]);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.delete('/api/patients/:id', async (req, res) => {
  try {
    await pool.query('DELETE FROM patients WHERE id=$1', [req.params.id]);
    res.json({ message: 'Patient deleted' });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// DOCTORS API
app.get('/api/doctors', async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM doctors ORDER BY created_at DESC');
    res.json(result.rows);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.post('/api/doctors', async (req, res) => {
  const { name, specialization, phone, email, availability } = req.body;
  try {
    const result = await pool.query(
      'INSERT INTO doctors (name, specialization, phone, email, availability) VALUES ($1,$2,$3,$4,$5) RETURNING *',
      [name, specialization, phone, email, availability || 'Available']
    );
    res.status(201).json(result.rows[0]);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.delete('/api/doctors/:id', async (req, res) => {
  try {
    await pool.query('DELETE FROM doctors WHERE id=$1', [req.params.id]);
    res.json({ message: 'Doctor deleted' });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// APPOINTMENTS API
app.get('/api/appointments', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT a.*, p.name as patient_name, d.name as doctor_name, d.specialization
      FROM appointments a
      JOIN patients p ON a.patient_id = p.id
      JOIN doctors d ON a.doctor_id = d.id
      ORDER BY a.appointment_date DESC, a.appointment_time DESC
    `);
    res.json(result.rows);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.post('/api/appointments', async (req, res) => {
  const { patient_id, doctor_id, appointment_date, appointment_time, notes } = req.body;
  try {
    const result = await pool.query(
      'INSERT INTO appointments (patient_id, doctor_id, appointment_date, appointment_time, notes) VALUES ($1,$2,$3,$4,$5) RETURNING *',
      [patient_id, doctor_id, appointment_date, appointment_time, notes]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.put('/api/appointments/:id/status', async (req, res) => {
  try {
    const result = await pool.query(
      'UPDATE appointments SET status=$1 WHERE id=$2 RETURNING *',
      [req.body.status, req.params.id]
    );
    res.json(result.rows[0]);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// DEPARTMENTS API
app.get('/api/departments', async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM departments');
    res.json(result.rows);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// STATS API
app.get('/api/stats', async (req, res) => {
  try {
    const [patients, doctors, appointments, departments] = await Promise.all([
      pool.query('SELECT COUNT(*) FROM patients'),
      pool.query('SELECT COUNT(*) FROM doctors'),
      pool.query("SELECT COUNT(*) FROM appointments WHERE status='Scheduled'"),
      pool.query('SELECT COUNT(*) FROM departments'),
    ]);
    res.json({
      totalPatients: parseInt(patients.rows[0].count),
      totalDoctors: parseInt(doctors.rows[0].count),
      scheduledAppointments: parseInt(appointments.rows[0].count),
      totalDepartments: parseInt(departments.rows[0].count),
    });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// Start server
initDB().then(() => {
  app.listen(PORT, () => console.log(`🏥 Hospital Backend running on port ${PORT}`));
});
