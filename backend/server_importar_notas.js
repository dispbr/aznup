module.exports = function (app, pool, authenticateToken, upload, XLSX) {

/* ================= CONVERTER DATA EXCEL ================= */

function excelDateToJSDate(serial){

if(!serial) return "";

if(typeof serial === "string") return serial;

const utc_days = Math.floor(serial - 25569);
const utc_value = utc_days * 86400;

const date = new Date(utc_value * 1000);

const dia = String(date.getDate()).padStart(2,"0");
const mes = String(date.getMonth()+1).padStart(2,"0");
const ano = date.getFullYear();

return `${dia}/${mes}/${ano}`;

}


/* ================= LISTAR NOTAS ================= */

app.get(
"/notas/list",
authenticateToken,
async (req,res)=>{

const r = await pool.query(`
SELECT *
FROM notas_fiscais
ORDER BY id DESC
LIMIT 5000
`);

res.json(r.rows);

});

app.put(
"/devolucoes/update/:id",
authenticateToken,
upload.single("foto"),
async (req,res)=>{

try{

const id = req.params.id;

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
nf_devolucao_observacao=$10
WHERE id=$11
`,[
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
id
]);

res.json({success:true});

}catch(err){

console.log(err);

res.status(500).json({
error:"Erro atualizar devolução"
});

}

});


/* ================= BUSCAR PEDIDO ================= */

app.get(
"/notas/pedido/:pedido",
authenticateToken,
async (req,res)=>{

try{

const pedido = req.params.pedido;

const r = await pool.query(`
SELECT
pedido,
data_emissao,
nota_fiscal,
destinatario,
produto_sku,
quantidade,
valor_total_nf
FROM notas_fiscais
WHERE pedido = $1
LIMIT 1
`,[pedido]);

if(r.rows.length === 0){

return res.json({
encontrado:false
});

}

res.json({
encontrado:true,
nota:r.rows[0]
});

}catch(err){

console.log(err);

res.status(500).json({
error:"Erro buscar pedido"
});

}

});


/* ================= APAGAR TODAS ================= */

app.post(
"/notas/delete-all",
authenticateToken,
async (req,res)=>{

await pool.query(`
TRUNCATE TABLE notas_fiscais
RESTART IDENTITY
`);

res.json({success:true});

});


/* ================= IMPORTAR NOTAS ================= */

app.post(
"/importar-notas",
authenticateToken,
async (req,res)=>{

try{

let notas = req.body;

if(!Array.isArray(notas)){

if(notas.notas) notas = notas.notas;
if(notas.notasImportadas) notas = notas.notasImportadas;

}

if(!Array.isArray(notas)){

return res.status(400).json({
msg:"Formato inválido de dados"
});

}

console.log("TOTAL NOTAS:",notas.length);


for(const n of notas){

let data_emissao = n.emissao || "";

/* Excel serial -> data */
if(typeof data_emissao === "number"){

data_emissao = excelDateToJSDate(data_emissao);

}

/* dd/mm/yyyy -> yyyy-mm-dd */
if(typeof data_emissao === "string" && data_emissao.includes("/")){

const [d,m,y] = data_emissao.split("/");

data_emissao = `${y}-${m}-${d}`;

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
VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
`,[
n.mplace,
n.nf,
n.pedido,
data_emissao,
n.destinatario,
n.produtoSku,
Number(n.qtd || 0),
Number(n.vUn || 0),
Number(n.vTotal || 0),
Number(n.desconto || 0),
Number(n.frete || 0),
Number(n.totalNF || 0)
]);

}

res.json({
success:true,
msg:"Notas importadas com sucesso"
});

}catch(err){

console.log("ERRO IMPORTAR:",err);

res.status(500).json({
msg:"Erro ao importar"
});

}

});


/* ================= CRIAR TABELA ================= */

async function criarTabelaNotas(){

await pool.query(`
CREATE TABLE IF NOT EXISTS notas_fiscais(
id SERIAL PRIMARY KEY,
marketplace VARCHAR(100),
nota_fiscal VARCHAR(50),
pedido VARCHAR(100),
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