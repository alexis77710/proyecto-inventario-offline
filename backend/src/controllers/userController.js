const userRepo = require('../repositories/userRepository');

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const VALID_ROLES = ['ADMIN', 'BODEGUERO'];

const getUsers = async (req, res) => {
    try {
        const users = await userRepo.getAllUsers();
        res.status(200).json(users);
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Error al obtener la lista de usuarios' });
    }
};

const updateUserRole = async (req, res) => {
    try {
        const { id } = req.params;
        const { role } = req.body;

        if (!UUID_REGEX.test(id)) {
            return res.status(400).json({ error: 'El ID de usuario no es un UUID válido' });
        }

        if (id === req.user.id) {
            return res.status(400).json({ error: 'No puedes cambiar tu propio rol' });
        }

        const normalizedRole = typeof role === 'string' ? role.trim().toUpperCase() : '';
        if (!VALID_ROLES.includes(normalizedRole)) {
            return res.status(400).json({
                error: 'El rol debe ser ADMIN o BODEGUERO'
            });
        }

        const updatedUser = await userRepo.updateUserRole(id, normalizedRole);
        if (!updatedUser) {
            return res.status(404).json({ error: 'Usuario no encontrado' });
        }

        res.status(200).json({
            message: 'Rol actualizado correctamente',
            user: updatedUser
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Error al actualizar el rol del usuario' });
    }
};

const updateUserStatus = async (req, res) => {
    try {
        const { id } = req.params;
        const { is_active } = req.body;

        if (!UUID_REGEX.test(id)) {
            return res.status(400).json({ error: 'El ID de usuario no es un UUID válido' });
        }

        if (id === req.user.id) {
            return res.status(400).json({ error: 'No puedes desactivar tu propia cuenta' });
        }

        if (typeof is_active !== 'boolean') {
            return res.status(400).json({
                error: 'El campo is_active debe ser un booleano (true o false)'
            });
        }

        const updatedUser = await userRepo.updateUserStatus(id, is_active);
        if (!updatedUser) {
            return res.status(404).json({ error: 'Usuario no encontrado' });
        }

        res.status(200).json({
            message: is_active ? 'Usuario activado correctamente' : 'Usuario desactivado correctamente',
            user: updatedUser
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Error al actualizar el estado del usuario' });
    }
};

module.exports = {
    getUsers,
    updateUserRole,
    updateUserStatus
};