const categoryRepo = require('../repositories/categoryRepository');

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const getCategories = async (req, res) => {
    try {
        const categories = await categoryRepo.getAllCategories();
        res.status(200).json(categories);
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Error al obtener las categorías' });
    }
};

const createCategory = async (req, res) => {
    try {
        const { name, description } = req.body;

        if (!name || typeof name !== 'string' || name.trim().length < 2) {
            return res.status(400).json({
                error: 'El nombre de la categoría es obligatorio y debe tener al menos 2 caracteres'
            });
        }

        const cleanName = name.trim();
        if (cleanName.length > 100) {
            return res.status(400).json({ error: 'El nombre no puede superar los 100 caracteres' });
        }

        const cleanDescription =
            description !== undefined && description !== null ? String(description).trim() : null;

        const newCategory = await categoryRepo.createCategory({
            name: cleanName,
            description: cleanDescription
        });

        res.status(201).json(newCategory);
    } catch (error) {
        if (error.code === '23505') {
            return res.status(409).json({ error: 'Ya existe una categoría activa con ese nombre' });
        }
        console.error(error);
        res.status(500).json({ error: 'Error al crear la categoría' });
    }
};

const updateCategory = async (req, res) => {
    try {
        const { id } = req.params;
        const { name, description } = req.body;

        if (!UUID_REGEX.test(id)) {
            return res.status(400).json({ error: 'El ID de categoría no es un UUID válido' });
        }

        if (!name || typeof name !== 'string' || name.trim().length < 2) {
            return res.status(400).json({
                error: 'El nombre de la categoría es obligatorio y debe tener al menos 2 caracteres'
            });
        }

        const cleanName = name.trim();
        if (cleanName.length > 100) {
            return res.status(400).json({ error: 'El nombre no puede superar los 100 caracteres' });
        }

        const cleanDescription =
            description !== undefined && description !== null ? String(description).trim() : undefined;

        const updated = await categoryRepo.updateCategory(id, {
            name: cleanName,
            description: cleanDescription
        });

        if (!updated) {
            return res.status(404).json({ error: 'Categoría no encontrada' });
        }

        res.status(200).json(updated);
    } catch (error) {
        if (error.code === '23505') {
            return res.status(409).json({ error: 'Ya existe otra categoría activa con ese nombre' });
        }
        console.error(error);
        res.status(500).json({ error: 'Error al actualizar la categoría' });
    }
};

const deleteCategory = async (req, res) => {
    try {
        const { id } = req.params;

        if (!UUID_REGEX.test(id)) {
            return res.status(400).json({ error: 'El ID de categoría no es un UUID válido' });
        }

        const deleted = await categoryRepo.deleteCategory(id);
        if (!deleted) {
            return res.status(404).json({ error: 'Categoría no encontrada' });
        }

        res.status(200).json({
            message: 'Categoría eliminada correctamente',
            category: deleted
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Error al eliminar la categoría' });
    }
};

module.exports = {
    getCategories,
    createCategory,
    updateCategory,
    deleteCategory
};