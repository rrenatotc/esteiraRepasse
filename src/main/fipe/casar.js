/* eslint-disable @typescript-eslint/explicit-function-return-type -- código copiado do app Estoque FIPE */
// Casamento descrição do Bravos → modelo da FIPE (copiado do app Estoque FIPE).
import OVERRIDES from './mapa.js'

const strip = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase();

/** Apelidos usados no campo Modelo/Marca -> nome da marca na FIPE. */
const BRAND_ALIASES = {
  VW: 'VW - VOLKSWAGEN', VOLKSWAGEN: 'VW - VOLKSWAGEN',
  CHEV: 'GM - CHEVROLET', CHEVROLET: 'GM - CHEVROLET', GM: 'GM - CHEVROLET',
  MMC: 'MITSUBISHI', MITSUBISHI: 'MITSUBISHI',
  HYD: 'HYUNDAI', HYUNDA: 'HYUNDAI',
  KIA: 'KIA MOTORS',
  CITROEN: 'CITROEN',
  MBENZ: 'MERCEDES-BENZ', 'M.BENZ': 'MERCEDES-BENZ', MERCEDES: 'MERCEDES-BENZ',
  LR: 'LAND ROVER',
};

/** Marcas escritas por extenso que aparecem sem barra no campo Modelo. */
const KNOWN_BRAND_WORDS = new Set([
  'CHEVROLET', 'TOYOTA', 'HYUNDAI', 'HONDA', 'FIAT', 'FORD', 'RENAULT', 'NISSAN',
  'PEUGEOT', 'CITROEN', 'JEEP', 'VOLVO', 'AUDI', 'BMW', 'KIA', 'SUZUKI', 'MITSUBISHI',
]);

/** Abreviacoes DENATRAN -> palavra usada pela FIPE. */
const ABBREV = {
  HL: 'HIGHLINE', CL: 'COMFORTLINE', TL: 'TRENDLINE',
  LGTD: 'LONGITUDE', LONG: 'LONGITUDE', LTD: 'LIMITED',
  PREC: 'PRECISION', EXCL: 'EXCLUSIVE', ALLU: 'ALLURE',
  TREK: 'TREKKING', PREM: 'PREMIER', TOUR: 'TOURING',
  PTECH: 'PURE', ADV: 'ADVENTURE', AIRC: 'AIRCROSS',
};

/** Sufixos de 2 letras do DENATRAN que nao identificam versao. */
const NOISE = new Set(['AT', 'MT', 'AD', 'AC', 'AE', 'AB', 'MA', 'MF', 'MB', 'CVT']);

/** Palavras que a FIPE usa em quase todo nome e que nao distinguem versao. */
const FILLER = new Set(['FLEX', 'AUT', 'MEC', 'TOTAL', 'MI', 'DIESEL', 'TURBO', 'ANOS']);

function tokens(text) {
  return tokensInfo(text).map(x => x.t);
}

/**
 * Tokens com a marca de abreviacao. A FIPE sinaliza truncagem com ponto final
 * ("Hig.", "Comfor.", "Excl."), e essa marca e o que autoriza casar por prefixo
 * sem risco de uma palavra inteira ser confundida com outra.
 */
function tokensInfo(text) {
  return strip(text)
    .replace(/[^A-Z0-9.]+/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .map(bruto => {
      const abbr = /[A-Z]\.$/.test(bruto);          // "HIG." sim, "1.0" nao
      const t = bruto.replace(/\.+$/, '');
      return { t: ABBREV[t] || t, abbr };
    })
    .filter(x => x.t.length >= 2);
}

/**
 * Nem todo token vale o mesmo. Codigos de potencia (200/250/270) e cilindrada
 * sao os que realmente separam versoes, entao pesam mais que uma palavra solta
 * como "Turbo", que aparece em meia duzia de versoes da mesma familia.
 */
function weight(token) {
  if (/^\d{3}$/.test(token)) return 3;
  if (/^\d\.\d$/.test(token)) return 2;
  if (/^[A-Z]{4,}$/.test(token)) return 2;
  return 1;
}

const compact = text => strip(text).replace(/[^A-Z0-9]/g, '');

/** Todas as palavras do nome, inclusive as de uma letra que `tokens` descarta. */
const palavrasDe = text => strip(text).split(/[^A-Z0-9]+/).filter(Boolean);

/**
 * Separa a marca da versao. Cobre "VW/TCROSS HL TSI", "(importado) I/VW/ TAOS CL"
 * e tambem "I/VW TIGUAN ALLSPACE RL", onde a marca vem separada por espaco.
 */
function splitModelo(modelo) {
  let t = strip(modelo).replace(/\(IMPORTADO\)/g, '').trim();
  t = t.replace(/^I\s*\//, '').trim();

  const slash = t.indexOf('/');
  if (slash !== -1) {
    return { brand: t.slice(0, slash).trim(), version: t.slice(slash + 1).trim() };
  }
  const [first, ...rest] = t.split(/\s+/);
  const key = first.replace(/[^A-Z.]/g, '');
  if (rest.length && (BRAND_ALIASES[key] || KNOWN_BRAND_WORDS.has(key))) {
    return { brand: first, version: rest.join(' ') };
  }
  return { brand: null, version: t };
}

function resolveBrand(brandList, ...candidates) {
  for (const raw of candidates) {
    if (!raw) continue;
    const key = strip(raw).replace(/[^A-Z.]/g, '');
    const target = BRAND_ALIASES[key] || strip(raw);
    const exact = brandList.find(b => strip(b.name) === target);
    if (exact) return exact;
    // Compara sem espacos: "CAOACHERY" tem que achar "Caoa Chery".
    const alvo = compact(target);
    if (alvo.length >= 3) {
      const semEspaco = brandList.find(b => compact(b.name) === alvo);
      if (semEspaco) return semEspaco;
      const parcial = brandList.find(b =>
        compact(b.name).includes(alvo) || alvo.includes(compact(b.name)));
      if (parcial) return parcial;
    }
  }
  return null;
}

/**
 * A planilha junta o que a FIPE separa: "TCROSS" para "T-Cross", "NLINE" para
 * "N Line", "CRV" para "CR-V". Emendamos palavras consecutivas a partir de cada
 * inicio de palavra -- nunca do meio de uma, senao "POLO" casaria com "Apolo".
 */
function emenda(vt, palavras) {
  for (let i = 0; i < palavras.length; i++) {
    let junto = '';
    for (let j = i; j < palavras.length && junto.length < vt.length; j++) {
      junto += palavras[j];
      if (junto === vt) return true;
    }
  }
  return false;
}

/**
 * Casamento do token de FAMILIA -- o que decide de qual carro estamos falando.
 * Aqui nao ha margem para prefixo: "Gol" nao pode atender por "GOLF", senao o
 * programa cota um Gol de R$ 46 mil no lugar de um Golf de R$ 76 mil. Exige
 * palavra identica ou emenda exata.
 */
function matchesFamily(vt, modelTokens, palavras) {
  return modelTokens.includes(vt) || palavras.includes(vt) || emenda(vt, palavras);
}

/**
 * Casamento dos demais tokens, usado so para pontuar dentro da familia ja fixada.
 * Aqui prefixo e util porque a FIPE abrevia ("Hig." por Highline), mas com freio:
 * a abreviacao tem que estar marcada por ponto, ou ser longa o bastante para nao
 * ser outra palavra inteira.
 */
function matches(vt, modelInfo, palavras) {
  for (const { t, abbr } of modelInfo) {
    if (t === vt) return true;
    if (vt.length >= 3 && t.startsWith(vt)) return true;          // TECHNO cobre TECH
    if (vt.startsWith(t) && (abbr ? t.length >= 3 : t.length >= 4 && vt.length - t.length <= 2)) {
      return true;                                                 // Hig. cobre HIGHLINE
    }
  }
  return emenda(vt, palavras);
}

/** Soma dos pesos dos tokens da planilha encontrados no nome da FIPE. */
function score(versionTokens, modelName) {
  const info = tokensInfo(modelName);
  const palavras = palavrasDe(modelName);
  return versionTokens.reduce(
    (sum, vt) => sum + (matches(vt, info, palavras) ? weight(vt) : 0), 0);
}

/**
 * Resolve um veiculo para modelos da FIPE.
 *
 * Devolve { brandId, escolhido, candidatos, confianca } onde:
 *   confianca 'alta'  -> vencedor isolado que explica todo o texto da planilha
 *   confianca 'media' -> vencedor isolado, mas sobrou token sem explicacao
 *   confianca 'baixa' -> empate; `escolhido` vem nulo e cabe ao usuario decidir
 * Ou { reason } quando nao ha nem candidato.
 */
async function resolve({ modelo, marca, anoMod }, { brandList, modelsOf, yearsOf }) {
  const override = OVERRIDES[String(modelo).trim()];
  const { brand: brandText, version } = splitModelo(modelo);
  let brandId, pool, vTokens = [];

  if (override === null) {
    // Marcado na tabela curada como "nunca decidir sozinho": ainda assim
    // tentamos levantar candidatos para a tela de revisao.
    const brand = resolveBrand(brandList, brandText, marca);
    if (!brand) return { reason: 'marca nao identificada' };
    brandId = Number(brand.code);
    const list = await modelsOf(brandId);
    if (!Array.isArray(list)) return { reason: 'lista de modelos indisponivel' };
    vTokens = tokens(version).filter(t => !NOISE.has(t));
    const family = vTokens[0];
    if (!family) return { reason: 'modelo sem versao' };
    pool = list.filter(m => matchesFamily(family, tokens(m.name), palavrasDe(m.name)))
               .map(m => ({ code: Number(m.code), name: m.name, s: score(vTokens, m.name) }));
    if (!pool.length) return { reason: 'modelo nao encontrado na FIPE' };
    return finalizar(brandId, pool, vTokens, anoMod, yearsOf, 'baixa', 'modelo ambiguo (tabela de conferencia)');
  }

  if (override) {
    const [oBrand, ...codes] = override;
    brandId = oBrand;
    const list = await modelsOf(brandId);
    const byCode = new Map((list || []).map(m => [Number(m.code), m.name]));
    pool = codes.map(c => ({ code: c, name: byCode.get(c) || `modelo ${c}`, s: 1 }));
    return finalizar(brandId, pool, [], anoMod, yearsOf, 'alta', null, true);
  }

  const brand = resolveBrand(brandList, brandText, marca);
  if (!brand) return { reason: 'marca nao identificada' };
  brandId = Number(brand.code);

  const list = await modelsOf(brandId);
  if (!Array.isArray(list)) return { reason: 'lista de modelos indisponivel' };

  vTokens = tokens(version).filter(t => !NOISE.has(t));
  if (!vTokens.length) return { reason: 'modelo sem versao' };

  const family = vTokens[0];
  const scored = list
    .map(m => ({ code: Number(m.code), name: m.name, s: score(vTokens, m.name) }))
    .filter(m => matchesFamily(family, tokens(m.name), palavrasDe(m.name)) && m.s > 0);
  if (!scored.length) return { reason: 'modelo nao encontrado na FIPE' };

  const total = vTokens.reduce((sum, t) => sum + weight(t), 0);
  const best = Math.max(...scored.map(m => m.s));
  let top = scored.filter(m => m.s === best);

  // Desempate valido apenas entre candidatos que explicam TUDO que a planilha
  // diz; se nenhum cobre o texto inteiro, qualquer escolha seria chute.
  const completos = top.filter(m => m.s === total);
  if (top.length > 1 && completos.length > 1) {
    const versionLabel = vTokens.join(' ');
    const extras = m => tokens(m.name)
      .filter(t => /^[A-Z]{3,}$/.test(t) && !FILLER.has(t) && score([t], versionLabel) === 0)
      .length;
    const menor = Math.min(...completos.map(extras));
    const enxutos = completos.filter(m => extras(m) === menor);
    if (enxutos.length === 1) top = enxutos;
  }

  const soFamilia = scored.length > 1 && best <= weight(family);
  const confianca = top.length > 1 || soFamilia ? 'baixa' : (best === total ? 'alta' : 'media');
  const motivo = soFamilia ? 'a planilha nao diz qual versao' : 'mais de uma versao compativel';

  return finalizar(brandId, top.length > 1 || soFamilia ? scored : top,
    vTokens, anoMod, yearsOf, confianca, motivo);
}

/** Mantem so quem oferece esse ano-modelo e decide se da para escolher sozinho. */
async function finalizar(brandId, pool, vTokens, anoMod, yearsOf, confianca, motivo, isOverride = false) {
  const alvo = String(anoMod).trim();
  const viaveis = [];
  // Sem cota na fonte oficial, conferimos TODOS os candidatos da familia. Cortar
  // aqui era o que fazia a versao correta nem chegar na tela de revisao.
  for (const cand of pool.sort((a, b) => b.s - a.s)) {
    const ys = await yearsOf(brandId, cand.code);
    if (!Array.isArray(ys)) continue;
    const hit = ys.filter(y => String(y.name).trim().startsWith(alvo));
    if (hit.length === 1) viaveis.push({ modelId: cand.code, yearId: hit[0].code, nome: cand.name, s: cand.s });
  }
  if (!viaveis.length) return { reason: `ano-modelo ${alvo} indisponivel` };

  // O filtro por ano frequentemente resolve o empate sozinho.
  if (viaveis.length === 1) {
    return { brandId, escolhido: viaveis[0], candidatos: viaveis, confianca: isOverride ? 'alta' : confianca };
  }
  const best = Math.max(...viaveis.map(v => v.s));
  const top = viaveis.filter(v => v.s === best);
  if (top.length === 1 && confianca !== 'baixa') {
    return { brandId, escolhido: top[0], candidatos: viaveis, confianca };
  }
  return {
    brandId, escolhido: null, confianca: 'baixa',
    candidatos: viaveis,
    reason: motivo || 'mais de uma versao nesse ano',
  };
}

/** Primeiro token significativo da descricao (POLO, TCROSS, ONIX...). */
function familiaDe(modelo) {
  const { version } = splitModelo(modelo);
  return tokens(version).filter(t => !NOISE.has(t))[0] || null;
}

export {
  resolve, splitModelo, tokens, tokensInfo, weight, matchesFamily, familiaDe, palavrasDe,
};
