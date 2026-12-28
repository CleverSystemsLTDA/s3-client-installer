# S3 Client Installer

<div align="center">
  <img src="/infra/images/splash.bmp" width="550" alt="capa">
</div>

<div align="center">
  <img src="/infra/images/capa.png" width="200" alt="install">
</div>

## Execução

Realize as alterações do software e empacote o mesmo

Clone o repositório do GitHub:

```bash
$ cd ~/your/directory/
$ git clone https://github.com/CleverSystemsLTDA/s3-client-installer.git
$ cd s3-client-installer
```

Adicione o executável na pasta `public`

> Obervação:
> Para a realizar o versionamento do .exe é necessário instalar o [Git Large File Storage](https://git-lfs.com/)
> ATENÇÃO NÃO SERÁ MAIS VERSIONADO O .EXE LFS É PAGO**

Crie um arquivo `electron-builder.yml` e adicione as variáveis:

```yml
appId: com.s3client-installer.ElectronAutoUpdate
publish:
  provider: github
  token: { github_token }
  repo: { nome_do_repositório }
  owner: { nome_da_organização }
  channel: latest
```

Como gerar um GitHub Token? [CLIQUE AQUI](https://docs.github.com/pt/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens)
>Deve se gerado um token da **maneira clássica**.

Altere a versão do software de acordo no `package.json`

Faça o commit e push das alterações

Execute o comando de deploy **utilizando git bash**:

```bash
$ export GH_TOKEN="seuToken"
```
```bash
$ npm run publish
```

Entre na [Release](https://github.com/CleverSystemsLTDA/s3-client-installer/releases) na versão gerada:

- Clique no icone de editar
- Clique em `Publish release`
- O status irá trocar de `Draft` para `Latest`

- Ao reniciar o software irá aparecer um notificação de uma nova atualização

## Bug e Melhorias:

- As vezes a janela que avisa a atualização não aparece

## Possíveis _features_ para implementar:

- Criar uma pipeline para gerar a _Release_ quando realizar o _push_ na _master_ (Exemplo: https://github.com/CleverSystemsLTDA/heartbeat/blob/master/.github/workflows/release.yml)
- Desabilitar o SmartScreen do Windows Defender ao executar o instalador
- Criar ambiente de desenvolvimento para teste

<hr/>
<p align="center"><i>powered by</i><br/><br/>
<a href="http://www.cleversystems.com.br/" target="_blank"><img width="250"src="https://cleversystems.com.br/wp-content/uploads/2021/01/site_logo.png"></a>
</p>

## Release ponte (Electron -> Rust)

A release ponte (**2.6.4**, ou uma 3.x), nos canais `alpha`, `v3alpha`, `v3beta`, `beta` e `latest`, leva o instalador Rust (`s3client-instalador`) dentro do NSIS e o roda no começo da instalação (`customInit`), só em Windows 10+ x64. Se o Rust instala, o NSIS abre o `C:\s3client\s3client.exe` e sai sem instalar o Electron; se não, segue a instalação Electron normal. O desenho está em `docs/desenho-atualizador.md` §11.5 e §11.12 do repo `s3-client-rs`. O código está em [`ponte.nsh`](ponte.nsh) (incluído pelo `installer.nsh`).

| Código de saída do instalador Rust | O NSIS faz |
|---|---|
| `0` (Rust instalado) | abre `C:\s3client\s3client.exe` como o usuário e sai, sem instalar o Electron. Se o exe não está lá, trata como falha |
| `10` (não é para este Windows), `11` (não tentar mais) | instala o Electron normalmente |
| exe não abriu (ex.: Windows de 32 bits) | instala o Electron normalmente |
| `20`, `21`, `64` ou qualquer outro | instala o Electron e, depois de extrair, roda `--concluir-volta` (o Rust devolve `config\` e `logs\`) |

`--sem-ponte` na linha de comando desliga tudo (é como a tarefa da ponte reinstala só o Electron). A janela "Atualizando o S3Client. Não desligue o computador." é do instalador Rust.

### Montar a ponte (build)

O canal vem do sufixo da versão do `package.json` (o `scripts/release.ps1` do `s3-client` grava, por exemplo, `2.6.4-alpha`, `2.6.4-beta` ou `2.6.4-latest`; ele ainda não aceita `v3alpha` nem `v3beta`). O instalador Rust só tem os canais `beta` e `latest`:

| Canal da versão | `--canal` passado ao Rust | Artefato do CI do `s3-client-rs` |
|---|---|---|
| `alpha`, `v3alpha`, `v3beta`, `beta` | `beta` | o `-beta` |
| `latest` | `latest` | o `-latest` |
| `test` ou sem sufixo | ponte desligada | nenhum |

Nos canais com ponte o build **precisa** do instalador Rust no disco e **falha** com `[PONTE_ERRO]` se ele não estiver lá ou se o SHA-256 não bater. **O build nunca baixa nada.** Pegue o artefato do CI do `s3-client-rs` (`s3client-instalador-<versão>-<beta|latest>.exe` e o `.exe.sha256` ao lado, no formato `<hash>  <nome>`) e:

- ponha os dois, e só eles, na pasta `instalador-rust\` (ignorada pelo git), ou
- aponte `S3CLIENT_INSTALADOR_RUST` para o `.exe` (e, se o hash estiver em outro lugar, `S3CLIENT_INSTALADOR_RUST_SHA256` para o `.sha256`), ou `S3CLIENT_INSTALADOR_RUST_DIR` para outra pasta.

A conferência está em [`scripts/instalador-rust.js`](scripts/instalador-rust.js). O instalador Rust vai dentro do NSIS (e não em `extraFiles`), então o instalador da ponte fica maior pelo tamanho dele.

### Testar sem instalar nada

```powershell
npm ci --ignore-scripts
powershell -NoProfile -ExecutionPolicy Bypass -File teste-ponte\rodar.ps1
```

Compila um instalador mínimo de teste com o `ponte.nsh` de verdade e um "instalador Rust" falso que só devolve um código de saída, e confere cada ramo da tabela acima e a conferência do build. Tudo numa pasta temporária; não instala o s3client, não usa `C:\s3client` e não publica nada.
