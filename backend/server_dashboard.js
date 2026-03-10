module.exports = function(app,pool,authenticateToken){

/* ================= DASHBOARD DEVOLUÇÕES ================= */

app.get(
"/dashboard/devolucoes",
authenticateToken,
async(req,res)=>{

try{

/* devoluções por mês */

const meses = await pool.query(`
SELECT
TO_CHAR(created_at,'YYYY-MM') as mes,
COUNT(*) as total,
SUM(valor_nota) as valor
FROM devolucoes
GROUP BY mes
ORDER BY mes
`);

/* SKUs mais devolvidos */

const skus = await pool.query(`
SELECT
sku,
COUNT(*) as qtde,
SUM(valor_nota) as valor
FROM devolucoes
GROUP BY sku
ORDER BY qtde DESC
LIMIT 10
`);

/* resumo mês atual */

const resumo = await pool.query(`
SELECT
COUNT(*) as total,
SUM(valor_nota) as valor
FROM devolucoes
WHERE DATE_TRUNC('month',created_at)
=
DATE_TRUNC('month',CURRENT_DATE)
`);

res.json({

meses:meses.rows,
skus:skus.rows,
resumo:resumo.rows[0]

});

}catch(err){

console.log(err);

res.status(500).json({
error:"Erro dashboard devoluções"
});

}

});

};