module.exports = function (app, pool, authenticateToken) {

    app.get(
        "/dashboard/devolucoes",
        authenticateToken,
        async (req, res) => {

            try {

                /* resumo */

                const resumo = await pool.query(`
SELECT
COUNT(*) total,
SUM(valor_nota) valor,
COUNT(DISTINCT sku) skus,
AVG(valor_nota) ticket
FROM devolucoes
WHERE DATE_TRUNC('month',created_at)
=
DATE_TRUNC('month',CURRENT_DATE)
`);

/* devoluções por mês */

const meses = await pool.query(`

SELECT
TO_CHAR(data_recebimento,'YYYY-MM') mes,
COUNT(*) total,
SUM(valor_nota) valor
FROM devolucoes
WHERE data_recebimento IS NOT NULL
GROUP BY mes
ORDER BY mes
`);


const devolucoesMes = await pool.query(`
SELECT
TO_CHAR(data_recebimento,'YYYY-MM') mes,
COUNT(*) qtde
FROM devolucoes
GROUP BY mes
ORDER BY mes DESC
LIMIT 12
`);

/* SKUs mais devolvidos */

const skus = await pool.query(`
                SELECT
                sku,
                    COUNT(*) qtde,
                        SUM(valor_nota) valor
GROUP BY sku
FROM devolucoes
ORDER BY qtde DESC
LIMIT 10
                    `);

/* devoluções por marketplace */

const marketplace = await pool.query(`
                SELECT
                marketplace,
                    COUNT(*) total
FROM marketplace_registros
GROUP BY marketplace
ORDER BY total DESC
                    `);

res.json({

resumo:resumo.rows[0],
meses:meses.rows,
skus:skus.rows,
marketplace:marketplace.rows,
devolucoesMes:devolucoesMes.rows


});

}catch(err){

console.log(err);

res.status(500).json({
error:"erro dashboard"
});

}

});

};