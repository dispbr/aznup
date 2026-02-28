module.exports = function (
  app,
  pool,
  authenticateToken,
  upload,
  XLSX
){

/* ===================================================
   CRIAR TABELAS
=================================================== */

async function criarMarketplace(){

  await pool.query(`
  CREATE TABLE IF NOT EXISTS marketplace_registros(
    id SERIAL PRIMARY KEY,

    marketplace VARCHAR(100),
    pedido VARCHAR(100),
    status VARCHAR(100),

    data_pedido DATE,
    mes_arquivo VARCHAR(10),

    sku_pai VARCHAR(200),
    variacao VARCHAR(200),

    preco_anunciado NUMERIC DEFAULT 0,
    comissao NUMERIC DEFAULT 0,
    frete NUMERIC DEFAULT 0,
    valor_liquido NUMERIC DEFAULT 0,

    UNIQUE(pedido, sku_pai, variacao)
  );
  `);

  await pool.query(`
  CREATE TABLE IF NOT EXISTS marketplace_arquivados(
    id SERIAL PRIMARY KEY,
    mes_arquivo VARCHAR(10) UNIQUE
  );
  `);

  console.log("✅ MARKETPLACE OK");
}

criarMarketplace();

/* ===================================================
   HELPERS
=================================================== */

function pick(obj,...names){
  for(const n of names){
    if(obj[n]!==undefined)
      return String(obj[n]).trim();
  }
  return "";
}

function money(v){
  if(!v) return 0;
  if(typeof v==="number") return v;

  v = String(v)
    .replace("R$","")
    .replace(/\./g,"")
    .replace(",",".")
    .trim();

  return parseFloat(v)||0;
}

function excelDate(v){

  if(!v) return null;

  if(typeof v==="number"){
    const d =
      new Date((v-25569)*86400*1000);

    return d.toISOString().split("T")[0];
  }

  if(v.includes("/")){
    const p=v.split("/");
    return `${p[2]}-${p[1]}-${p[0]}`;
  }

  return null;
}

/* ===================================================
   IMPORTAR EXCEL
=================================================== */

app.post(
"/marketplace/import",
authenticateToken,
upload.single("file"),
async(req,res)=>{

try{

const wb = XLSX.read(
  req.file.buffer,
  {type:"buffer"}
);

const sheet =
  wb.Sheets[wb.SheetNames[0]];

const dados =
  XLSX.utils.sheet_to_json(
    sheet,{defval:""}
  );

let importados=0;

for(const item of dados){

const data = excelDate(
  pick(item,"DATA PEDIDO","Data Pedido")
);

if(!data) continue;

const d = new Date(data);

const mesArquivo =
  String(d.getMonth()+1).padStart(2,"0")
  +"."+d.getFullYear();

await pool.query(`
INSERT INTO marketplace_registros
(marketplace,pedido,status,data_pedido,
 sku_pai,variacao,
 preco_anunciado,comissao,frete,
 valor_liquido,mes_arquivo)

VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)

ON CONFLICT(pedido,sku_pai,variacao)
DO UPDATE SET
 status=EXCLUDED.status,
 preco_anunciado=EXCLUDED.preco_anunciado,
 comissao=EXCLUDED.comissao,
 frete=EXCLUDED.frete,
 valor_liquido=EXCLUDED.valor_liquido
`,
[
pick(item,"MARKETPLACE"),
pick(item,"PEDIDO").trim(),
pick(item,"STATUS"),
data,
pick(item,"SKU PAI"),
pick(item,"VARIAÇÃO"),
money(pick(item,"Preço Anunciado")),
money(pick(item,"Comissão")),
money(pick(item,"Frete")),
money(pick(item,"Valor Líquido")),
mesArquivo
]);

importados++;
}

res.json({success:true,importados});

}catch(err){
console.log(err);
res.status(500).json({error:true});
}

});

/* ===================================================
   LISTAR
=================================================== */

app.get(
"/marketplace/list",
authenticateToken,
async(req,res)=>{

const r = await pool.query(`
SELECT *,
EXISTS(
 SELECT 1
 FROM marketplace_arquivados a
 WHERE a.mes_arquivo =
       marketplace_registros.mes_arquivo
) AS arquivado
FROM marketplace_registros
ORDER BY data_pedido DESC
LIMIT 1000
`);

res.json(r.rows);
});

/* ===================================================
   LISTAR POR MES
=================================================== */

app.get(
"/marketplace/list/:mes",
authenticateToken,
async(req,res)=>{

const r = await pool.query(`
SELECT *,
EXISTS(
 SELECT 1
 FROM marketplace_arquivados a
 WHERE a.mes_arquivo =
       marketplace_registros.mes_arquivo
) AS arquivado
FROM marketplace_registros
WHERE mes_arquivo=$1
ORDER BY data_pedido DESC
`,[req.params.mes]);

res.json(r.rows);
});

/* ===================================================
   ARQUIVAR
=================================================== */

app.post(
"/marketplace/arquivar",
authenticateToken,
async(req,res)=>{

const {mes,ano}=req.body;

const mesArquivo =
  String(mes).padStart(2,"0")+"."+ano;

await pool.query(`
INSERT INTO marketplace_arquivados(mes_arquivo)
VALUES($1)
ON CONFLICT DO NOTHING
`,[mesArquivo]);

res.json({success:true});
});

/* ===================================================
   DESFAZER
=================================================== */

app.post(
"/marketplace/desfazer",
authenticateToken,
async(req,res)=>{

const {mes,ano}=req.body;

const mesArquivo =
  String(mes).padStart(2,"0")+"."+ano;

await pool.query(`
DELETE FROM marketplace_arquivados
WHERE mes_arquivo=$1
`,[mesArquivo]);

res.json({success:true});
});

/* ===================================================
   VER SE MES ESTA ARQUIVADO
=================================================== */

app.get(
"/marketplace/arquivado/:mes",
authenticateToken,
async(req,res)=>{

const r = await pool.query(`
SELECT 1
FROM marketplace_arquivados
WHERE mes_arquivo=$1
`,[req.params.mes]);

res.json({
arquivado:r.rows.length>0
});
});

/* ===================================================
   BUSCA GLOBAL (ATIVO + ARQUIVADO)
=================================================== */

app.get(
"/marketplace/buscar",
authenticateToken,
async (req,res)=>{

const {pedido} = req.query;

const r = await pool.query(`
SELECT
m.*,
nf.destinatario,
nf.nota_fiscal,
nf.valor_total_nf

FROM marketplace_registros m

LEFT JOIN notas_fiscais nf
ON nf.produto_sku ILIKE '%'||m.sku_pai||'%'

WHERE TRIM(m.pedido) ILIKE '%'||$1||'%'

LIMIT 1
`,[pedido]);

console.log("RESULTADO SQL:", r.rows);

res.json(r.rows);

});
/* ===================================================
   APAGAR TUDO
=================================================== */

app.post(
"/marketplace/delete-all",
authenticateToken,
async(req,res)=>{

await pool.query(`
TRUNCATE marketplace_registros
RESTART IDENTITY
`);

res.json({success:true});
});

};