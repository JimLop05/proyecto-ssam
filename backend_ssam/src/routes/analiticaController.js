// backend_ssam/src/routes/analiticaRoutes.js
const express = require('express');
const router = express.Router();
const auth = require('../middlewares/auth');
const requireRol = require('../middlewares/roles');
const {
    getAlertasItems,
    getBrechasHabilidad,
    getPrediccionesRiesgo,
    getRecomendaciones
} = require('../controllers/analiticaController');

// Solo el Subdirector puede ver esto
const soloSubdirector = requireRol('SUBDIR_DEP');

router.get('/alertas/items', auth, soloSubdirector, getAlertasItems);
router.get('/alertas/brechas', auth, soloSubdirector, getBrechasHabilidad);
router.get('/advising/predicciones', auth, soloSubdirector, getPrediccionesRiesgo);
router.get('/advising/recomendaciones', auth, soloSubdirector, getRecomendaciones);

module.exports = router;