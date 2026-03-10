module.exports = function (app, pool, authenticateToken) {

const multer = require("multer");

/* STORAGE DA FOTO */

const storage = multer.diskStorage({

destination:(req,file,cb)=>{
cb(null,"uploads/devolucoes");
},

filename:(req,file,cb)=>{

const ext = file.originalname.split(".").pop();

cb(null,Date.now()+"."+ext);

}

});

const upload = multer({storage});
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
          dataRecebimento,
          numero_pedido,
          dataPedido,
          nr_nf,
          destinatario,
          sku,
          quantidade,
          valor_nota,
          nf_devolucao,
          nf_devolucao_observacao,
          observacao,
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

  /* ================= DELETAR ================= */

  app.delete(
    "/devolucoes/:id",
    authenticateToken,
    async (req, res) => {

      try {

        const id = req.params.id;

        await pool.query(
          "DELETE FROM devolucoes WHERE id=$1",
          [id]
        );

        res.json({ success: true });

      } catch (err) {

        console.error(err);

        res.status(500).json({
          success: false,
          error: "Erro ao excluir devolução"
        });

      }

    });


  app.put(
    "/devolucoes/update/:id",
    authenticateToken,
    upload.single("foto"),
    async (req, res) => {

      try {

        const id = req.params.id;

        const foto =
          req.file ? req.file.filename : null;

        await pool.query(`
UPDATE devolucoes
SET
data_recebimento=$1,
numero_pedido=$2,
data_pedido=$3,
nr_nf=$4,
destinatario=$5,
sku=$6,
quantidade=$7,
valor_nota=$8,
nf_devolucao=$9,
nf_devolucao_observacao=$10,
foto = COALESCE($11,foto)
WHERE id=$12
`, [
          req.body.data_recebimento || null,
          req.body.numero_pedido,
          req.body.data_pedido || null,
          req.body.nr_nf,
          req.body.destinatario,
          req.body.sku,
          req.body.quantidade,
          req.body.valor_nota,
          req.body.nf_devolucao,
          req.body.nf_devolucao_observacao,
          foto,
          id
        ]);

        res.json({ success: true });

      } catch (err) {

        console.log(err);

        res.status(500).json({
          error: "Erro atualizar devolução"
        });

      }

    });


  app.delete(
    "/devolucoes/foto/:id",
    authenticateToken,
    async (req, res) => {

      try {

        const id = req.params.id;

        await pool.query(`
UPDATE devolucoes
SET foto = NULL
WHERE id = $1
`, [id]);

        res.json({ success: true });

      } catch (err) {

        console.log(err);


        res.status(500).json({ error: "Erro ao remover foto" });

      }

    });
};

async function buscarPedido(){

const pedido =
document.getElementById("numero_pedido").value;

if(!pedido) return;

const res = await fetchAuth(
"/notas/pedido/"+pedido
);

if(!res) return;

const data = await res.json();

if(!data.encontrado){

alert("Pedido não encontrado");

return;

}

const n = data.nota;

document.getElementById("data_pedido").value =
n.data_emissao?.split("T")[0] || "";

document.getElementById("nr_nf").value =
n.nota_fiscal || "";

document.getElementById("destinatario").value =
n.destinatario || "";

document.getElementById("sku").value =
n.produto_sku || "";

document.getElementById("quantidade").value =
n.quantidade || 1;

document.getElementById("valor_nota").value =
n.valor_total_nf || "";

}
