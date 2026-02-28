async function listarNotas(req,res){
  res.json([]);
}

async function importarNotas(req,res){
  res.json({ success:true });
}

module.exports = {
  listarNotas,
  importarNotas
};