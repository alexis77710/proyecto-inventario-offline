// syncController.js
// Este archivo contiene los controladores para la sincronización 
// de datos entre el cliente 
// offline y el servidor.

const syncRepo = require('../repositories/syncRepository');

const MAX_BATCH_SIZE = 100;
const CLOCK_DRIFT_TOLERANCE_MS = 5000; // 5 segundos de margen por desfase mínimo de reloj

const pullChanges = async (req, res) => {
    try {
        const { last_sync } = req.query;

        if (last_sync) {
            const parsedDate = new Date(last_sync);

            if (isNaN(parsedDate.getTime())) {
                return res.status(400).json({
                    error: 'El parámetro last_sync debe ser una fecha válida en formato ISO 8601'
                });
            }

            if (parsedDate.getTime() > Date.now() + CLOCK_DRIFT_TOLERANCE_MS) {
                return res.status(400).json({
                    error: 'El parámetro last_sync no puede ser una fecha futura'
                });
            }
        }

        const syncData = await syncRepo.getPullChanges(last_sync || null);
        res.status(200).json(syncData);
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Error interno al obtener los cambios de sincronización' });
    }
};

const pushChanges = async (req, res) => {
    try {
        const { movements, device_id } = req.body;

        if (!Array.isArray(movements) || movements.length === 0) {
            return res.status(400).json({
                error: 'Debes enviar un arreglo "movements" con al menos un movimiento'
            });
        }

        if (movements.length > MAX_BATCH_SIZE) {
            return res.status(400).json({
                error: `El lote excede el límite máximo de ${MAX_BATCH_SIZE} movimientos por sincronización`
            });
        }

        const pushReport = await syncRepo.processPushMovements(
            movements,
            req.user.id,
            device_id || null
        );
        res.status(200).json(pushReport);
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Error interno al procesar el lote de sincronización' });
    }
};

module.exports = { pullChanges, pushChanges };