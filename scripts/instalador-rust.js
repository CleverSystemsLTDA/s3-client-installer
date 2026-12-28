#!/usr/bin/env node
/*
 * Confere o instalador Rust que a release ponte leva dentro do NSIS e grava o
 * caminho dele num .nsh para o `ponte.nsh` incluir.
 *
 *   node scripts/instalador-rust.js <saida.nsh>
 *
 * É chamado pelo makensis (`!system`) quando o canal do build é alpha, v3alpha,
 * v3beta, beta ou latest.
 * Sai com 0 se o arquivo está lá e o SHA-256 bate; senão, com 1 e uma mensagem
 * que começa com [PONTE_ERRO]. NUNCA baixa nada: o arquivo tem de estar no disco.
 *
 * Onde está o arquivo (nesta ordem):
 *   S3CLIENT_INSTALADOR_RUST      caminho do .exe (absoluto, ou relativo à pasta do projeto)
 *   S3CLIENT_INSTALADOR_RUST_DIR  pasta com um (só um) s3client-instalador*.exe
 *                                 (padrão: instalador-rust\ na pasta do projeto)
 * O hash vem de:
 *   S3CLIENT_INSTALADOR_RUST_SHA256  caminho do .sha256 (padrão: <exe>.sha256)
 * Formato do .sha256, o do artefato do CI do s3-client-rs: "<hash>  <nome>".
 */
'use strict';

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const PROJETO = path.resolve(__dirname, '..');

// O console do Windows (cmd, via makensis) estraga acento: a saída vai sem ele.
const semAcento = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '');

function falhar(mensagem) {
  // stdout: o makensis repassa a saída do filho; o electron-builder a mostra no erro do build.
  console.log(semAcento(`\n[PONTE_ERRO] ${mensagem}\n`));
  process.exit(1);
}

function absoluto(caminho) {
  return path.resolve(PROJETO, caminho);
}

const saida = process.argv[2];
if (!saida) falhar('uso: node scripts/instalador-rust.js <saida.nsh>');

// Nunca deixa um .nsh velho de um build anterior valer por este.
fs.rmSync(saida, { force: true });

function achar() {
  const exe = process.env.S3CLIENT_INSTALADOR_RUST;
  if (exe) {
    const caminho = absoluto(exe);
    if (!fs.existsSync(caminho)) {
      falhar(`S3CLIENT_INSTALADOR_RUST aponta para um arquivo que não existe: ${caminho}`);
    }
    return caminho;
  }
  const pasta = absoluto(process.env.S3CLIENT_INSTALADOR_RUST_DIR || 'instalador-rust');
  let nomes = [];
  try {
    nomes = fs.readdirSync(pasta).filter((n) => /^s3client-instalador.*\.exe$/i.test(n));
  } catch {
    falhar(
      `a release ponte leva o instalador Rust dentro, e a pasta ${pasta} não existe.\n` +
        '  Ponha lá o s3client-instalador-<versão>-<beta|latest>.exe e o .exe.sha256 do CI do s3-client-rs,\n' +
        '  ou aponte S3CLIENT_INSTALADOR_RUST para o .exe (S3CLIENT_INSTALADOR_RUST_DIR para outra pasta).\n' +
        '  O build não baixa nada da internet.',
    );
  }
  if (nomes.length === 0) {
    falhar(
      `nenhum s3client-instalador*.exe em ${pasta}.\n` +
        '  Ponha lá o .exe e o .exe.sha256 do CI do s3-client-rs, ou aponte S3CLIENT_INSTALADOR_RUST para o .exe.\n' +
        '  O build não baixa nada da internet.',
    );
  }
  if (nomes.length > 1) {
    falhar(
      `mais de um instalador Rust em ${pasta}: ${nomes.join(', ')}.\n` +
        '  Deixe só o desta release, ou aponte S3CLIENT_INSTALADOR_RUST para o .exe certo.',
    );
  }
  return path.join(pasta, nomes[0]);
}

const exe = achar();

// MZ no começo e "PE\0\0" onde o cabeçalho diz: pega um arquivo errado, vazio ou cortado.
{
  const fd = fs.openSync(exe, 'r');
  try {
    const topo = Buffer.alloc(64);
    const lidos = fs.readSync(fd, topo, 0, 64, 0);
    if (lidos < 64 || topo.toString('latin1', 0, 2) !== 'MZ') {
      falhar(`${exe} não é um .exe do Windows (sem o cabeçalho MZ).`);
    }
    const pe = topo.readUInt32LE(0x3c);
    const marca = Buffer.alloc(4);
    if (fs.readSync(fd, marca, 0, 4, pe) < 4 || marca.toString('latin1') !== 'PE\0\0') {
      falhar(`${exe} não é um .exe do Windows (sem o cabeçalho PE).`);
    }
  } finally {
    fs.closeSync(fd);
  }
}

const arquivoHash = process.env.S3CLIENT_INSTALADOR_RUST_SHA256
  ? absoluto(process.env.S3CLIENT_INSTALADOR_RUST_SHA256)
  : `${exe}.sha256`;
if (!fs.existsSync(arquivoHash)) {
  falhar(
    `falta o arquivo do hash: ${arquivoHash}\n` +
      '  O CI do s3-client-rs publica o .exe.sha256 ao lado do .exe ("<hash>  <nome>"). Sem ele o build não segue.',
  );
}
const linha = fs
  .readFileSync(arquivoHash, 'utf8')
  .split(/\r?\n/)
  .map((l) => l.trim())
  .find((l) => l !== '');
const m = linha && /^([0-9a-fA-F]{64})\s+\*?(.+)$/.exec(linha);
if (!m) {
  falhar(`${arquivoHash} não está no formato "<hash sha256>  <nome>".`);
}
const esperado = m[1].toLowerCase();
const nomeNoHash = m[2].trim();

const real = crypto.createHash('sha256').update(fs.readFileSync(exe)).digest('hex');
if (real !== esperado) {
  falhar(
    `o SHA-256 de ${exe} não bate com o de ${arquivoHash}.\n` +
      `  esperado: ${esperado}\n  do arquivo: ${real}\n` +
      '  O arquivo foi trocado ou veio cortado. Pegue de novo o artefato do CI.',
  );
}

const aviso =
  path.basename(nomeNoHash).toLowerCase() !== path.basename(exe).toLowerCase()
    ? `  (aviso: o nome no .sha256 é "${nomeNoHash}", e o arquivo é "${path.basename(exe)}")\n`
    : '';

// No NSIS, "$" abre variável: escapa.
const nsis = (t) => t.replace(/\$/g, '$$$$');
fs.mkdirSync(path.dirname(saida), { recursive: true });
fs.writeFileSync(
  saida,
  `# Gerado por scripts/instalador-rust.js. Nao edite nem versione.\n` +
    `!define PONTE_RUST_EXE "${nsis(exe)}"\n` +
    `!define PONTE_RUST_SHA256 "${real}"\n`,
);

console.log(
  semAcento(
    `[PONTE] instalador Rust: ${exe}\n` +
      `[PONTE] sha256 conferido: ${real} (${(fs.statSync(exe).size / 1048576).toFixed(1)} MB)\n` +
      aviso,
  ),
);
