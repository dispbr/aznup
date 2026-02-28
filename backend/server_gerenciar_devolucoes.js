module.exports = function (app, pool, authenticateToken) {

  const multer = require("multer");

  const upload = multer({
    dest: "uploads/devolucoes/"
  });


  /* ================= TABELA ================= */

  async function criarTabelaDevolucoes() {

    await pool.query(`
CREATE TABLE IF NOT EXISTS devolucoes(
id SERIAL PRIMARY KEY,

data_recebimento DATE,
numero_pedido VARCHAR(100),
data_pedido DATE,
nr_nf VARCHAR(100),

destinatario VARCHAR(200),
sku VARCHAR(200),

quantidade NUMERIC DEFAULT 1,
valor_nota NUMERIC DEFAULT 0,

nf_devolucao VARCHAR(100),
nf_devolucao_observacao TEXT,
observacao TEXT,

created_at TIMESTAMP DEFAULT NOW()
);
`);

    console.log("DEVOLUÇÕES OK 🚀");
  }

  criarTabelaDevolucoes();

  app.get(
    "/devolucoes",
    authenticateToken,
    async (req, res) => {

      const r = await pool.query(`
SELECT * FROM devolucoes
ORDER BY id DESC
`);

      res.json(r.rows);

    });
  /* ================= REGISTRAR ================= */

  app.post(
    "/devolucoes/register",
    authenticateToken,
    upload.single("foto"),
    async (req, res) => {
      try {

        const {
          data_recebimento,
          numero_pedido,
          data_pedido,
          nr_nf,
          destinatario,
          sku,
          quantidade,
          valor_nota,
          nf_devolucao,
          nf_devolucao_observacao,
          observacao
        } = req.body;

        // ✅ evita erro de DATE vazio
        const dataRecebimento =
          data_recebimento || null;

        const dataPedido =
          data_pedido || null;

        const foto = req.file ? req.file.filename : null;

        await pool.query(`
  INSERT INTO devolucoes(
  data_recebimento,
  numero_pedido,
  data_pedido,
  nr_nf,
  destinatario,
  sku,
  quantidade,
  valor_nota,
  nf_devolucao,
  nf_devolucao_observacao,
  observacao,
  foto
  )
  VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
  `, [
          req.body.data_recebimento,
          req.body.numero_pedido,
          req.body.data_pedido,
          req.body.nr_nf,
          req.body.destinatario,
          req.body.sku,
          req.body.quantidade,
          req.body.valor_nota,
          req.body.nf_devolucao,
          req.body.nf_devolucao_observacao,
          req.body.observacao,
          foto
        ]);

        res.json({ success: true });

      } catch (err) {
        console.log(err);
        res.status(500).json({ error: "Erro ao registrar devolução" });
      }

    });


  /* ================= LISTAR ================= */

  app.get(
    "/devolucoes",
    authenticateToken,
    async (req, res) => {

      const r = await pool.query(`
SELECT *
FROM devolucoes
ORDER BY created_at DESC
`);

      res.json(r.rows);
    });


  /* ================= BUSCA INTELIGENTE ================= */

  app.get(
    "/devolucoes/buscar/:pedido",
    authenticateToken,
    async (req, res) => {

      try {
          
        const numeroPedido =
          req.params.pedido?.trim();

        /* ================= MARKETPLACE ================= */

        const market = await pool.query(`
        SELECT *
        FROM marketplace_registros
        WHERE TRIM(LOWER(numero_pedido))
              = TRIM(LOWER($1))
        LIMIT 1
      `, [numeroPedido]);

        if (!market.rows.length) {
          return res.json({ found: false });
        }

        const marketplace = market.rows[0];

        /* ================= PEDIDO ERP ================= */

        const pedidoERP = await pool.query(`
        SELECT *
        FROM pedido
        WHERE sku = $1
           OR variacao = $2
        LIMIT 1
      `, [
          marketplace.sku,
          marketplace.variacao
        ]);

        /* ================= NOTA FISCAL ================= */

          const nf = await pool.query(`
          SELECT *
          FROM notas_fiscais
          WHERE
              TRIM(LOWER(pedido)) = TRIM(LOWER($1))
          AND TRIM(LOWER(produto_sku)) = TRIM(LOWER($2))
          LIMIT 1
      `, [
                numeroPedido,
                marketplace.variacao
              ]);

        /* ================= RESPOSTA ================= */

        res.json({
          found: true,
          marketplace,
          pedido: pedidoERP.rows[0] || null,
          nota_fiscal: nf.rows[0] || null
          });
          console.log("NF ENCONTRADA:", nf.rows);

      } catch (err) {

        console.error("ERRO BUSCAR DEVOLUÇÃO:", err);

        res.status(500).json({
          found: false,
          error: true
        });
      }
    })
};
