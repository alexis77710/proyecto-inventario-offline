// authController.js
// Este archivo contiene los controladores para manejar las rutas de autenticación
// como registro y login de usuarios.

const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const authRepo = require("../repositories/authRepository");

const register = async (req, res) => {
  try {
    let { name, email, password } = req.body;
    // forzar el rol por seguridad:
    const role = "BODEGUERO";
    if (!name || !email || !password) {
      return res
        .status(400)
        .json({ error: "Nombre, email y contraseña son obligatorios" });
    }

    // Limpiar espacios en blanco accidentales
    name = name.trim();
    email = email.trim().toLowerCase();

    // 1. Validar longitud del nombre
    if (name.length < 3) {
      return res
        .status(400)
        .json({ error: "El nombre debe tener al menos 3 caracteres" });
    }

    // ^[a-zA-ZáéíóúÁÉÍÓÚñÑ\s]+$ -> Solo permite letras (incluyendo tildes y ñ) y espacios
    const nameRegex = /^[a-zA-ZáéíóúÁÉÍÓÚñÑ\s]+$/;
    if (!nameRegex.test(name)) {
      return res
        .status(400)
        .json({
          error:
            "El nombre solo puede contener letras y espacios, sin números ni caracteres especiales",
        });
    }

    // 2. Validar formato de Email (debe tener @ y un dominio válido)
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      return res
        .status(400)
        .json({ error: "El formato del correo electrónico es inválido" });
    }

    // 3. Validar fortaleza de la contraseña (12 chars, 1 mayúscula, 1 número, 1 especial)
    // (?=.*[A-Z])   -> Al menos una mayúscula
    // (?=.*\d)      -> Al menos un número
    // (?=.*[\W_])   -> Al menos un carácter especial (no alfanumérico)
    // .{12,}        -> Mínimo 12 caracteres de longitud
    const passwordRegex = /^(?=.*[A-Z])(?=.*\d)(?=.*[\W_]).{12,}$/;
    if (!passwordRegex.test(password)) {
      return res
        .status(400)
        .json({
          error:
            "La contraseña debe tener al menos 12 caracteres, incluir una mayúscula, un número y un carácter especial",
        });
    }

    // 4. Verificar si el correo ya existe
    const existingUser = await authRepo.getUserByEmail(email);
    if (existingUser) {
      return res.status(400).json({ error: "El correo ya está registrado" });
    }

    // Encriptar la contraseña y guardar...
    const salt = await bcrypt.genSalt(10);
    const password_hash = await bcrypt.hash(password, salt);

    const newUser = await authRepo.createUser({
      name,
      email,
      password_hash,
      role,
    });
    res
      .status(201)
      .json({ message: "Usuario registrado exitosamente", user: newUser });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Error al registrar el usuario" });
  }
};

const login = async (req, res) => {
  try {
    const { email: rawEmail, password } = req.body;

    // PRIMERO validamos que nos hayan mandado las cosas
    if (!rawEmail || !password) {
      return res.status(400).json({ error: "Email y contraseña son obligatorios" });
    }

    // AHORA SÍ, sabiendo que existe, lo limpiamos y lo pasamos a minúsculas
    const email = rawEmail.trim().toLowerCase();

    // 1. Buscar al usuario por correo
    const user = await authRepo.getUserByEmail(email);
    if (!user) {
      return res.status(401).json({ error: "Credenciales inválidas" }); // Usamos un mensaje genérico por seguridad
    }

    // 2. Comparar la contraseña enviada con la encriptada
    const validPassword = await bcrypt.compare(password, user.password_hash);
    if (!validPassword) {
      return res.status(401).json({ error: "Credenciales inválidas" });
    }

    // 3. Generar el Token JWT (Carnet VIP válido por 24 horas)
    const token = jwt.sign(
      { id: user.id, role: user.role },
      process.env.JWT_SECRET,
      { expiresIn: "24h" },
    );

    res.json({
      message: "Login exitoso",
      token, // Este es el chorrero de texto que Flutter guardará
      user: { id: user.id, name: user.name, role: user.role },
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Error al iniciar sesión" });
  }
};

module.exports = { register, login };
