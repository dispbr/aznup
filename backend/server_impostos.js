module.exports = function(app, pool, authenticateToken){

/* =========================================
   CRIAR TABELA VENDAS (SE NÃO EXISTIR)
=========================================*/

async function criarTabela(){

await pool.query(`
CREATE TABLE IF NOT EXISTS vendas(
  id SERIAL PRIMARY KEY,
  data DATE,
  total NUMERIC DEFAULT 0,
  created_at TIMESTAMP DEFAULT NOW()
);
`);

console.log("✅ Tabela vendas OK");

}

criarTabela();


/* =========================================
   CALCULAR IMPOSTOS
=========================================*/

app.post(
"/impostos",
authenticateToken,
async(req,res)=>{

try{

const dataInicial =
  req.body.dataInicial || null;

const dataFinal =
  req.body.dataFinal || null;


/* ===== FATURAMENTO ===== */

const result = await pool.query(`
SELECT
COALESCE(SUM(total),0) faturamento
FROM vendas
WHERE
($1::date IS NULL OR data >= $1)
AND
($2::date IS NULL OR data <= $2)
`,[
dataInicial,
dataFinal
]);

const faturamento =
Number(result.rows[0].faturamento);


/* ===== SIMPLES NACIONAL EXEMPLO ===== */

let aliquota = 6; // exemplo
let imposto = faturamento * (aliquota/100);


/* ===== RESPOSTA ===== */

res.json({
faturamento,
base: faturamento,
aliquota,
imposto
});

}catch(err){

console.log(err);

res.status(500).json({
error:"Erro calcular impostos"
});

}

});

};