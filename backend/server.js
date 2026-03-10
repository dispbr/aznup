require("dotenv").config();
const express = require("express");
const cors = require("cors");
const jwt = require("jsonwebtoken");
const bcrypt = require("bcryptjs");
/*const bcrypt = require("bcrypt");*/
/*const bcrypt = require("bcryptjs");*/
const { Pool } = require("pg");
const path = require("path");
const multer = require("multer");
const XLSX = require("xlsx");
const app = express();
app.use(cors());
app.use(express.json({limit:"50mb"}));
app.use(express.urlencoded({ limit: "50mb", extended:true }));
app.use(express.static(path.join(__dirname, "../frontend")));
const morgan = require("morgan")
app.use(morgan("dev"))


const pool = new Pool({
  connectionString: process.env.DATABASE_URL,

});

const SECRET = process.env.JWT_SECRET || "supersecretkey";

const upload = multer({ storage: multer.memoryStorage() });

let importProgress = { total: 0, atual: 0, status: "idle" };
let lixeira = [];



/* ================= AUTH ================= */

function authenticateToken(req, res, next) {
  const token = req.headers.authorization?.split(" ")[1];
  if (!token) return res.status(401).json({ error: "Token não enviado" });

  jwt.verify(token, SECRET, (err, user) => {
    if (err) return res.status(403).json({ error: "Token inválido" });
    req.user = user;
    next();
  });
}



/* ================= DATABASE ================= */

async function criarTabelas() {

  await pool.query(`
CREATE SEQUENCE IF NOT EXISTS products_codigo_seq START 1;
`);

  await pool.query(`
CREATE TABLE IF NOT EXISTS products(
 id SERIAL PRIMARY KEY,
 codigo INTEGER UNIQUE,
 nome VARCHAR(200),
 fornecedor VARCHAR(200),
 sku VARCHAR(100),
 cor VARCHAR(100),
 tamanho VARCHAR(100),
 estoque INTEGER DEFAULT 0,
 preco_custo NUMERIC DEFAULT 0,
 preco_venda NUMERIC DEFAULT 0,
 variacao VARCHAR(50),
 barcode VARCHAR(100),
 ano INTEGER
);
`);

  await pool.query(`
CREATE TABLE IF NOT EXISTS suppliers(
 id SERIAL PRIMARY KEY,
 nome VARCHAR(200) UNIQUE
);
`);

  await pool.query(`
CREATE TABLE IF NOT EXISTS users(
 id SERIAL PRIMARY KEY,
 username VARCHAR(100) UNIQUE,
 password TEXT,
 role VARCHAR(20) DEFAULT 'admin'
);
`);

  await pool.query(`
SELECT setval(
'products_codigo_seq',
(SELECT COALESCE(MAX(codigo::INTEGER),0)+1 FROM products)
);
`);
  await pool.query(`
CREATE TABLE IF NOT EXISTS marketplace_registros(
 id SERIAL PRIMARY KEY,
 marketplace VARCHAR(100),
 pedido VARCHAR(100),
 status VARCHAR(100),
 data_pedido DATE,
 sku_pai VARCHAR(200),
 variacao VARCHAR(200),
 preco_anunciado NUMERIC DEFAULT 0,
 comissao NUMERIC DEFAULT 0,
 frete NUMERIC DEFAULT 0,
 valor_liquido NUMERIC DEFAULT 0
);
`);


  console.log("ERP DATABASE OK 🚀");
}
criarTabelas();

async function criarTabelaMarketplace() {

  await pool.query(`
  CREATE TABLE IF NOT EXISTS marketplace(
    id SERIAL PRIMARY KEY,
    marketplace VARCHAR(100),
    pedido VARCHAR(100),
    status VARCHAR(100),
    data_pedido DATE,
    sku_pai VARCHAR(100),
    variacao VARCHAR(100),
    preco_anunciado NUMERIC DEFAULT 0,
    comissao NUMERIC DEFAULT 0,
    frete NUMERIC DEFAULT 0,
    valor_liquido NUMERIC DEFAULT 0
  );
  `);

  await pool.query(`
CREATE TABLE IF NOT EXISTS marketplace(
  id SERIAL PRIMARY KEY,

  marketplace VARCHAR(100),
  pedido VARCHAR(100),
  status VARCHAR(100),

  data_pedido DATE,

  sku_pai VARCHAR(150),
  variacao VARCHAR(150),

  preco_anunciado NUMERIC DEFAULT 0,
  comissao NUMERIC DEFAULT 0,
  frete NUMERIC DEFAULT 0,
  valor_liquido NUMERIC DEFAULT 0,

  arquivado BOOLEAN DEFAULT false,
  mes_arquivo VARCHAR(20)
);
`);


  console.log("MARKETPLACE DB OK");
}

criarTabelaMarketplace();


async function criarMarketplace() {

  await pool.query(`
    CREATE TABLE IF NOT EXISTS marketplace(
      id SERIAL PRIMARY KEY,
      marketplace VARCHAR(100),
      pedido VARCHAR(100),
      status VARCHAR(100),
      data_pedido DATE,
      sku_pai VARCHAR(100),
      variacao VARCHAR(100),
      preco_anunciado NUMERIC,
      comissao NUMERIC,
      frete NUMERIC,
      valor_liquido NUMERIC
    );
  `);

  await pool.query(`
CREATE TABLE IF NOT EXISTS marketplace_registros(
 id SERIAL PRIMARY KEY,
 marketplace VARCHAR(100),
 pedido VARCHAR(100),
 status VARCHAR(100),
 data_pedido DATE,
 sku_pai VARCHAR(200),
 variacao VARCHAR(200),
 preco_anunciado NUMERIC DEFAULT 0,
 comissao NUMERIC DEFAULT 0,
 frete NUMERIC DEFAULT 0,
 valor_liquido NUMERIC DEFAULT 0,
 mes_arquivo VARCHAR(10)
);
`);


  console.log("MARKETPLACE DB OK");
}

criarMarketplace();









/* ================= LOGIN ================= */

app.post("/login", async (req, res) => {

console.log("BODY RECEBIDO:", req.body);   // 👈 ADICIONE ESTA LINHA

 const { username, password } = req.body;

 const r = await pool.query(
  "SELECT * FROM users WHERE username=$1",
  [username]

);

console.log("HASH NO BANCO:", r.rows[0].password);

 if (!r.rows.length) {
  return res.status(400).json({ error: "Usuário inválido" });
 }

 const ok = await bcrypt.compare(
  password,
  r.rows[0].password
 );
console.log("RESULTADO BCRYPT:", ok);
 if (!ok) {
  return res.status(400).json({ error: "Senha inválida" });
 }

 const token = jwt.sign(
  { id: r.rows[0].id, role: r.rows[0].role },
  SECRET,
  { expiresIn: "30m" }
 );

 res.json({
  token,
  role: r.rows[0].role
 });

});

/* ================= ROOT ================= */

app.get("/", (req, res) => {
  res.sendFile(
    path.join(__dirname, "../frontend/login.html")
  );
});


/* ================= START ================= */

criarAdmin();
app.listen(process.env.PORT || 3001, () => {
  console.log("ERP MASTER PRO ONLINE 🚀");
});


require("./server_marketplace")(
  app,
  pool,
  authenticateToken,
  upload,
  XLSX
);

console.log("DB:", process.env.DATABASE_URL);


require("./server_importar_notas")(
  app,
  pool,
  authenticateToken,
  upload,
  XLSX
);

require("./server_cadastro_produtos")(
  app,
  pool,
  authenticateToken,
  upload,
  XLSX
);

app.get("/db-test", async (req, res) => {

  const r = await pool.query(`
   SELECT current_database()
 `);

  res.json(r.rows);
});


require("./server_gerenciar_devolucoes")(
  app,
  pool,
  authenticateToken
);

require("./server_impostos")(app, pool, authenticateToken);




app.use(express.static(path.join(__dirname,"../frontend")));

/* SERVIR IMAGENS */
app.use("/uploads", express.static(path.join(__dirname,"uploads")));


const devolucoesRoutes =
  require("./routes/devolucoes.routes");

app.use("/devolucoes", devolucoesRoutes);


app.use(
  express.static(
    path.join(__dirname, "../frontend")
  )
);



async function criarAdmin(){

 const r = await pool.query(
   "SELECT * FROM users WHERE username=$1",
   ["admin"]
 );

 if(!r.rows.length){

   const hash = await bcrypt.hash("123456",10);

   await pool.query(
     "INSERT INTO users(username,password,role) VALUES($1,$2,$3)",
     ["admin",hash,"admin"]
   );

   console.log("✅ ADMIN CRIADO (admin / 123456)");
 }

}

require("./server_dashboard_devolucoes")(app,pool,authenticateToken);

