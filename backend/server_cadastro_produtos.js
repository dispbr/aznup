const multer = require("multer");
const XLSX = require("xlsx");

const upload = multer({ dest: "uploads/" });

module.exports = function (app, pool, authenticateToken) {

/* =====================================================
   CRIAR TABELAS
=====================================================*/

async function criarTabelas(){

await pool.query(`
CREATE TABLE IF NOT EXISTS fornecedores(
  id SERIAL PRIMARY KEY,
  nome VARCHAR(150) UNIQUE
);
`);

await pool.query(`
CREATE TABLE IF NOT EXISTS produtos(
  id SERIAL PRIMARY KEY,
  codigo VARCHAR(50),
  nome VARCHAR(200),
  fornecedor VARCHAR(150),
  sku VARCHAR(100),
  cor VARCHAR(50),
  tamanho VARCHAR(50),
  sku_completo VARCHAR(200),
  estoque NUMERIC DEFAULT 0,
  preco_custo NUMERIC DEFAULT 0,
  preco_venda NUMERIC DEFAULT 0,
  variacao VARCHAR(20),
  ncm VARCHAR(50),
  ano INTEGER,
  created_at TIMESTAMP DEFAULT NOW()
);
`);

console.log("✅ Cadastro Produtos OK");

}

criarTabelas();



/* =====================================================
   LISTAR PRODUTOS
=====================================================*/

app.get("/products", authenticateToken, async(req,res)=>{

 const {ano} = req.query;

 let query;
 let params=[];

/* TODOS → ATIVOS */

 if(!ano){

   query = `
   SELECT * FROM produtos
   WHERE arquivado=false
   ORDER BY id DESC
   `;

 }else{

   /* ANO → ARQUIVADOS */

   query = `
   SELECT * FROM produtos
   WHERE arquivado=true
   AND ano=$1
   ORDER BY id DESC
   `;

   params.push(ano);
 }

 const r = await pool.query(query,params);

 res.json(r.rows);

});

/* =====================================================
   INSERIR PRODUTO
=====================================================*/

app.post("/products", authenticateToken, async (req,res)=>{

const p = req.body;

await pool.query(`
INSERT INTO produtos(
codigo,nome,fornecedor,sku,cor,tamanho,sku_completo,
estoque,preco_custo,preco_venda,variacao,ncm,ano
)
VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
`,[
p.codigo,
p.nome,
p.fornecedor,
p.sku,
p.cor,
p.tamanho,
p.sku_completo,
p.estoque,
p.preco_custo,
p.preco_venda,
p.variacao,
p.ncm,
p.ano
]);

res.json({success:true});

});

/* =====================================================
   DELETE PRODUTO
=====================================================*/

app.delete("/products/:id", authenticateToken, async(req,res)=>{

await pool.query(
"DELETE FROM produtos WHERE id=$1",
[req.params.id]
);

res.json({success:true});

});

/* =====================================================
   AUTO SAVE INLINE
=====================================================*/

app.put("/products/:id/campo", authenticateToken, async(req,res)=>{

const {campo, valor} = req.body;

await pool.query(
`UPDATE produtos SET ${campo}=$1 WHERE id=$2`,
[valor, req.params.id]
);

res.json({success:true});

});

app.put("/products/:id/arquivar",authenticateToken,async(req,res)=>{
await pool.query(
"UPDATE produtos SET arquivado=true WHERE id=$1",
[req.params.id]
);

res.json({success:true});

});

app.put("/products/:id/desarquivar",authenticateToken,async(req,res)=>{
await pool.query(
"UPDATE produtos SET arquivado=false WHERE id=$1",
[req.params.id]
);

res.json({success:true});

});

/* =====================================================
   GERAR CÓDIGO AUTOMÁTICO
=====================================================*/

app.get("/products/next-code", authenticateToken, async(req,res)=>{

const r = await pool.query(`
SELECT LPAD(
COALESCE(MAX(codigo)::int + 1,1)::text,
4,'0'
) codigo
FROM produtos
`);

res.json({codigo:r.rows[0].codigo});

});

/* =====================================================
   IMPORTAR EXCEL ⭐⭐⭐
=====================================================*/

app.post(
"/products/import-excel",
authenticateToken,
upload.single("file"),
async (req,res)=>{

try{

if(!req.file)
 return res.status(400).json({error:"Arquivo não enviado"});

const workbook = XLSX.readFile(req.file.path);
const sheet = workbook.Sheets[workbook.SheetNames[0]];
const dados = XLSX.utils.sheet_to_json(sheet);

/* ================= FUNÇÃO NUMERO ================= */
function valorFinanceiro(v){

 if(v === null || v === undefined || v === "")
   return 0;

 /* já veio número */
 if(typeof v === "number")
   return Number(v);

 let txt = String(v).trim();

 /* remove moeda */
 txt = txt.replace(/R\$/gi,"");

 /* remove espaços */
 txt = txt.replace(/\s/g,"");

 /* se tiver vírgula → padrão BR */
 if(txt.includes(",")){
   txt = txt.replace(/\./g,"");
   txt = txt.replace(",",".");
 }

 let numero = Number(txt);

 /* PROTEÇÃO ERP */
 if(numero > 1000 && numero % 1 === 0){
   numero = numero / 10;
 }

 return numero || 0;
}

/*
function excelNumero(valor){

 if(!valor) return 0;

 let v = String(valor)
  .replace("R$","")
  .replace(/\./g,"")
  .replace(",",".")
  .trim();

 return Number(v) || 0;
}
*/

let importados = 0;
let ignorados = 0;

/* ================= LOOP IMPORTAÇÃO ================= */

for(const linha of dados){

 const nome       = linha["Nome"] || "";
 const fornecedor = linha["Fornecedor"] || "";
 const sku        = String(linha["Sku"] || "").trim();
 const cor        = linha["Cor"] || "";
 const tamanho    = linha["Tamanho"] || "";

 if(!sku){
   ignorados++;
   continue;
 }

 /* SKU DUPLICADO */

 const existe = await pool.query(
   "SELECT id FROM produtos WHERE sku=$1 LIMIT 1",
   [sku]
 );

 if(existe.rows.length){
   ignorados++;
   continue;
 }

 const sku_completo =
  [sku,cor,tamanho].filter(Boolean).join("-");

 const estoque = Number(linha["Estoque"] || 0);
 const custo   = valorFinanceiro(linha["Custo"]);
 const venda   = valorFinanceiro(linha["Venda"]);

 const variacao =
   custo>0
   ? (((venda-custo)/custo)*100).toFixed(2)+"%"
   : "0%";

 const ncm =
   String(linha["NCM"] || "")
   .replace(".0","");

 const ano =
   Number(linha["Ano"]) ||
   new Date().getFullYear();

 /* GERAR CODIGO */

 const codigoRes = await pool.query(`
   SELECT LPAD(
     COALESCE(MAX(codigo)::int+1,1)::text,
     4,'0'
   ) codigo
   FROM produtos
 `);

 const codigo = codigoRes.rows[0].codigo;

 /* INSERT */

 await pool.query(`
 INSERT INTO produtos(
   codigo,
   nome,
   fornecedor,
   sku,
   cor,
   tamanho,
   sku_completo,
   estoque,
   preco_custo,
   preco_venda,
   variacao,
   ncm,
   ano
 )
 VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
 `,[
   codigo,
   nome,
   fornecedor,
   sku,
   cor,
   tamanho,
   sku_completo,
   estoque,
   custo,
   venda,
   variacao,
   ncm,
   ano
 ]);

 importados++;
}

/* ================= RESULTADO ================= */

res.json({
 success:true,
 importados,
 ignorados
});

}catch(err){

 console.log("ERRO IMPORT:",err);
 res.status(500).json({error:"Erro importar Excel"});
}

});

/* =====================================================
   APAGAR TODOS PRODUTOS
=====================================================*/

app.post(
"/products/delete-all",
authenticateToken,
async(req,res)=>{

await pool.query(`DELETE FROM produtos`);
res.json({success:true});

});

/* =====================================================
   FORNECEDORES
=====================================================*/

app.get("/suppliers", authenticateToken, async(req,res)=>{

const r = await pool.query(`
SELECT * FROM fornecedores ORDER BY nome
`);

res.json(r.rows);

});



app.post("/suppliers", authenticateToken, async(req,res)=>{

await pool.query(`
INSERT INTO fornecedores(nome)
VALUES($1)
ON CONFLICT(nome) DO NOTHING
`,[req.body.nome]);

res.json({success:true});

});

app.delete("/suppliers/:id", authenticateToken, async(req,res)=>{

await pool.query(
"DELETE FROM fornecedores WHERE id=$1",
[req.params.id]
);

res.json({success:true});

});

};

