    async function importarMarketplace(){

    const res = await fetchAuth("/marketplace/importar",{
        method:"POST"
    });

    if(!res) return;

    const data = await res.json();

    if(data.success){
        alert("✔ Dados importados");
        carregarRegistros();
    }
    }


    async function salvarNoBanco(){

    const res = await fetchAuth("/marketplace/save",{
        method:"POST"
    });

    if(!res) return;

    const data = await res.json();

    if(data.success){
        alert("✔ Salvo no banco");
    }
    }


    async function apagarTudo(){

    if(!confirm("Apagar TODOS os registros?")) return;

    const res = await fetchAuth(
        "/marketplace/delete-all",
        { method:"POST" }
    );

    if(!res) return;

    alert("✔ Registros apagados");

    carregarRegistros();
    }


    async function arquivarMes(){

    const mes =
        document.getElementById("filtroMes").value;

    const ano =
        document.getElementById("filtroAno").value;

    if(!mes || !ano){
        alert("Selecione mês e ano");
        return;
    }

    const mesArquivo =
        String(mes).padStart(2,"0")+"."+ano;

    const res = await fetchAuth(
        "/marketplace/arquivar/"+mesArquivo,
        { method:"POST" }
    );

    if(!res) return;

    alert("✔ Arquivado");

    carregarRegistros();
    }

    async function desarquivarMes(){

    const mes =
        document.getElementById("filtroMes").value;

    const ano =
        document.getElementById("filtroAno").value;

    const mesArquivo =
        String(mes).padStart(2,"0")+"."+ano;

    const res = await fetchAuth(
        "/marketplace/desarquivar/"+mesArquivo,
        { method:"POST" }
    );

    if(!res) return;

    alert("✔ Dados restaurados");

    carregarRegistros();
    }

    async function filtrarMesAno(){

    const mes =
        document.getElementById("filtroMes").value;

    const ano =
        document.getElementById("filtroAno").value;

    const mesArquivo =
        String(mes).padStart(2,"0")+"."+ano;

    carregarRegistros(mesArquivo);
    }

    async function carregarRegistros(mesArquivo="ATUAL"){

    const res = await fetchAuth(
        "/marketplace/list/"+mesArquivo
    );

    if(!res) return;

    const dados = await res.json();

    renderTabela(dados);
    }

    async function adicionarFornecedor(){

    const nome =
        document.getElementById("novoFornecedor").value.trim();

    if(!nome){
        alert("Digite o fornecedor");
        return;
    }

    const res = await fetch("/suppliers",{
        method:"POST",
        headers:{
        "Content-Type":"application/json",
        Authorization:"Bearer "+token
        },
        body:JSON.stringify({nome})
    });

    const data = await res.json();

    if(data.success){

        document.getElementById("novoFornecedor").value="";

        // 🔥 ATUALIZA COMBOBOX
        await carregarFornecedores();

    }else{
        alert("Erro ao salvar fornecedor");
    }
    }

    async function carregarFornecedores(){

    const res = await fetch("/suppliers",{
        headers:{
        Authorization:"Bearer "+token
        }
    });

    const fornecedores = await res.json();

    const select = document.getElementById("fornecedor");

    select.innerHTML =
        "<option value=''>Selecione</option>";

    fornecedores.forEach(f=>{
        select.innerHTML += `
        <option value="${f.nome}">
            ${f.nome}
        </option>`;
    });
    }
