// controllers/productController.js
// este controlador maneja las solicitudes relacionadas con los productos

const productRepo = require('../repositories/productRepository');

const getProducts = async (req, res) => {
    try {
        const products = await productRepo.getAllProducts();
        res.json(products);
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Error al obtener los productos' });
    }
};

const createProduct = async (req, res) => {
    try {
        const { name, sku, price } = req.body;

        // BLINDAJE PUNTO 5: Validaciones de producto
        if (!name || name.trim() === '') return res.status(400).json({ error: 'El nombre es obligatorio' });
        if (!sku || sku.trim() === '') return res.status(400).json({ error: 'El SKU es obligatorio' });
        if (price === undefined || isNaN(price) || price < 0) return res.status(400).json({ error: 'El precio debe ser un número válido mayor o igual a 0' });

        const newProduct = await productRepo.createProduct(req.body);
        res.status(201).json(newProduct);
    } catch (error) {
        console.error(error);
        // BLINDAJE PUNTO 6: Error 23505 de Postgres es "Unique violation"
        if (error.code === '23505') {
            return res.status(400).json({ error: 'El SKU ya está en uso. Debe ser único.' });
        }
        res.status(500).json({ error: 'Error al crear el producto' });
    }
};

const updateProduct = async (req, res) => {
    try {
        const { id } = req.params;
        const { name, sku, price } = req.body;

        if (!name || name.trim() === '') return res.status(400).json({ error: 'El nombre es obligatorio' });
        if (!sku || sku.trim() === '') return res.status(400).json({ error: 'El SKU es obligatorio' });
        if (price === undefined || isNaN(price) || price < 0) return res.status(400).json({ error: 'El precio debe ser un número válido mayor o igual a 0' });

        const updatedProduct = await productRepo.updateProduct(id, req.body);
        
        if (!updatedProduct) {
            return res.status(404).json({ error: 'Producto no encontrado' });
        }
        res.json(updatedProduct);
    } catch (error) {
        console.error(error);
        if (error.code === '23505') {
            return res.status(400).json({ error: 'El SKU ya está en uso por otro producto.' });
        }
        res.status(500).json({ error: 'Error al actualizar el producto' });
    }
};

const deleteProduct = async (req, res) => {
    try {
        const { id } = req.params;
        const deletedProduct = await productRepo.deleteProduct(id);
        
        if (!deletedProduct) {
            return res.status(404).json({ error: 'Producto no encontrado' });
        }
        res.json({ message: 'Producto eliminado correctamente (Soft Delete)' });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Error al eliminar el producto' });
    }
};

module.exports = { getProducts, createProduct, updateProduct, deleteProduct };
