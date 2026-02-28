const router = require("express").Router();

router.get("/buscar/:pedido", async (req,res)=>{

  const pedido = req.params.pedido;

  res.json({
    found:true,
    pedido:pedido
  });

});

module.exports = router;