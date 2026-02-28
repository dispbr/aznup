module.exports = function(app,pool,authenticateToken,upload,XLSX){

/* ================= LISTAR ================= */

app.get(
"/notas/list",
authenticateToken,
async(req,res)=>{

  const r = await pool.query(`
    SELECT *
    FROM notas_fiscais
    ORDER BY id DESC
    LIMIT 1000
  `);

  res.json(r.rows);
});

/* ================= APAGAR ================= */

app.post(
"/notas/delete-all",
authenticateToken,
async(req,res)=>{

  await pool.query(`
    TRUNCATE TABLE notas_fiscais
    RESTART IDENTITY
  `);

  res.json({success:true});
});

/* ================= IMPORTAR ================= */

app.post(
"/notas/import",
authenticateToken,
async (req,res)=>{

try{
  console.log(req.body.notas[0]);
  const { notas } = req.body;

  if(!notas?.length){
    return res.json({success:true});
  }

  const values = [];
  const params = [];

  let i = 1;

  for(const n of notas){

    values.push(`(
      $${i++},$${i++},$${i++},$${i++},
      $${i++},$${i++},$${i++},$${i++},
      $${i++},$${i++},$${i++},$${i++}
      )`);

    params.push(
      n.mplace,
      n.nf,
      n.pedido, // ⭐ AQUI
      n.emissao,
      n.destinatario,
      n.produtoSku,
      Number(n.qtd||0),
      Number(n.vUn||0),
      Number(n.vTotal||0),
      Number(n.desconto||0),
      Number(n.frete||0),
      Number(n.totalNF||0)
    );
  }

  await pool.query(`
    INSERT INTO notas_fiscais(
      marketplace,
      nota_fiscal,
      pedido,
      data_emissao,
      destinatario,
      produto_sku,
      quantidade,
      valor_unitario,
      valor_total,
      valor_desconto,
      valor_frete,
      valor_total_nf
    )
    VALUES ${values.join(",")}
  `, params);

  res.json({ success:true });

}catch(err){

  console.error("ERRO IMPORTAÇÃO NOTAS:", err);

  res.status(500).json({
    success:false,
    error:"Erro ao salvar notas"
  });
}

});
/* ================= TABELA ================= */

async function criarTabelaNotas(){

  await pool.query(`
    CREATE TABLE IF NOT EXISTS notas_fiscais(
      id SERIAL PRIMARY KEY,
      marketplace VARCHAR(100),
      nota_fiscal VARCHAR(50),
      pedido VARCHAR(100),  -- ⭐ NOVO
      data_emissao DATE,
      destinatario VARCHAR(300),
      produto_sku VARCHAR(150),
      quantidade NUMERIC,
      valor_unitario NUMERIC,
      valor_total NUMERIC,
      valor_desconto NUMERIC,
      valor_frete NUMERIC,
      valor_total_nf NUMERIC
    );
  `);

  console.log("NOTAS OK 🚀");
}

criarTabelaNotas();

};