/**
 * Consulta CNPJ em várias APIs públicas (base Receita Federal), com fallback.
 * Roda só no servidor — o front não chama esses hosts diretamente.
 */

export type CnpjLookupResult = {
  cnpj: string;
  razao_social: string;
  nome_fantasia: string;
  cnae_fiscal: string;
  cnae_fiscal_descricao: string;
  logradouro: string;
  numero: string;
  complemento: string;
  bairro: string;
  municipio: string;
  uf: string;
  cep: string;
  endereco: string;
  fonte: string;
};

const ONLY_DIGITS = /^\d{14}$/;

export const normalizeCnpjDigits = (value: string) => String(value || "").replace(/\D/g, "");

/** Validação dos dígitos verificadores do CNPJ. */
export const isValidCnpj = (digits: string): boolean => {
  if (!ONLY_DIGITS.test(digits)) return false;
  if (/^(\d)\1{13}$/.test(digits)) return false;
  const calc = (base: string, factors: number[]) => {
    const sum = factors.reduce((acc, factor, i) => acc + Number(base[i]) * factor, 0);
    const mod = sum % 11;
    return mod < 2 ? 0 : 11 - mod;
  };
  const d1 = calc(digits.slice(0, 12), [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
  const d2 = calc(digits.slice(0, 12) + String(d1), [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
  return digits.endsWith(`${d1}${d2}`);
};

const digitosCnae = (value: unknown) => String(value ?? "").replace(/\D/g, "");

const texto = (value: unknown) => {
  if (value == null) return "";
  return String(value).trim();
};

const montarEndereco = (parts: {
  logradouro?: string;
  numero?: string;
  complemento?: string;
  bairro?: string;
  municipio?: string;
  uf?: string;
  cep?: string;
}) => {
  const linha1 = [parts.logradouro, parts.numero].filter(Boolean).join(", ");
  const linha2 = [parts.complemento, parts.bairro].filter(Boolean).join(" - ");
  const cidade = [parts.municipio, parts.uf].filter(Boolean).join("/");
  const cep = parts.cep ? `CEP ${parts.cep}` : "";
  return [linha1, linha2, cidade, cep].filter(Boolean).join(" - ");
};

const fromBrasilShape = (raw: any, fonte: string, cnpj: string): CnpjLookupResult | null => {
  const razao = texto(raw?.razao_social || raw?.nome);
  if (!razao) return null;
  const logradouro = texto(raw?.logradouro);
  const numero = texto(raw?.numero);
  const complemento = texto(raw?.complemento);
  const bairro = texto(raw?.bairro);
  const municipio = texto(raw?.municipio);
  const uf = texto(raw?.uf);
  const cep = texto(raw?.cep).replace(/\D/g, "");
  const cnae = digitosCnae(raw?.cnae_fiscal);
  const cnaeDesc = texto(raw?.cnae_fiscal_descricao);
  return {
    cnpj,
    razao_social: razao,
    nome_fantasia: texto(raw?.nome_fantasia || raw?.fantasia),
    cnae_fiscal: cnae,
    cnae_fiscal_descricao: cnaeDesc,
    logradouro,
    numero,
    complemento,
    bairro,
    municipio,
    uf,
    cep,
    endereco: montarEndereco({ logradouro, numero, complemento, bairro, municipio, uf, cep }),
    fonte,
  };
};

const fromCnpja = (raw: any, cnpj: string): CnpjLookupResult | null => {
  const razao = texto(raw?.company?.name);
  if (!razao) return null;
  const addr = raw?.address || {};
  const main = raw?.mainActivity || {};
  const logradouro = texto(addr.street || addr.logradouro);
  const numero = texto(addr.number || addr.numero);
  const complemento = texto(addr.details || addr.complemento);
  const bairro = texto(addr.district || addr.bairro);
  const municipio = texto(addr.city || addr.municipio);
  const uf = texto(addr.state || addr.uf);
  const cep = texto(addr.zip || addr.cep).replace(/\D/g, "");
  const cnae = digitosCnae(main.id || main.code);
  const cnaeDesc = texto(main.text || main.description);
  return {
    cnpj,
    razao_social: razao,
    nome_fantasia: texto(raw?.alias || raw?.company?.alias),
    cnae_fiscal: cnae,
    cnae_fiscal_descricao: cnaeDesc,
    logradouro,
    numero,
    complemento,
    bairro,
    municipio,
    uf,
    cep,
    endereco: montarEndereco({ logradouro, numero, complemento, bairro, municipio, uf, cep }),
    fonte: "cnpja",
  };
};

const fromCnpjWs = (raw: any, cnpj: string): CnpjLookupResult | null => {
  const est = raw?.estabelecimento || {};
  const razao = texto(raw?.razao_social);
  if (!razao) return null;
  const atv = est?.atividade_principal || {};
  const logradouro = [texto(est.tipo_logradouro), texto(est.logradouro)].filter(Boolean).join(" ");
  const numero = texto(est.numero);
  const complemento = texto(est.complemento);
  const bairro = texto(est.bairro);
  const municipio = texto(est.cidade?.nome || est.municipio);
  const uf = texto(est.estado?.sigla || est.uf);
  const cep = texto(est.cep).replace(/\D/g, "");
  const cnae = digitosCnae(atv.id || atv.codigo || atv.subclasse);
  const cnaeDesc = texto(atv.descricao || atv.texto);
  return {
    cnpj,
    razao_social: razao,
    nome_fantasia: texto(est.nome_fantasia),
    cnae_fiscal: cnae,
    cnae_fiscal_descricao: cnaeDesc,
    logradouro,
    numero,
    complemento,
    bairro,
    municipio,
    uf,
    cep,
    endereco: montarEndereco({ logradouro, numero, complemento, bairro, municipio, uf, cep }),
    fonte: "cnpj.ws",
  };
};

const fromReceitaWs = (raw: any, cnpj: string): CnpjLookupResult | null => {
  if (texto(raw?.status).toUpperCase() === "ERROR") return null;
  const razao = texto(raw?.nome);
  if (!razao) return null;
  const atv = Array.isArray(raw?.atividade_principal) ? raw.atividade_principal[0] : null;
  const logradouro = texto(raw?.logradouro);
  const numero = texto(raw?.numero);
  const complemento = texto(raw?.complemento);
  const bairro = texto(raw?.bairro);
  const municipio = texto(raw?.municipio);
  const uf = texto(raw?.uf);
  const cep = texto(raw?.cep).replace(/\D/g, "");
  return {
    cnpj,
    razao_social: razao,
    nome_fantasia: texto(raw?.fantasia),
    cnae_fiscal: digitosCnae(atv?.code),
    cnae_fiscal_descricao: texto(atv?.text),
    logradouro,
    numero,
    complemento,
    bairro,
    municipio,
    uf,
    cep,
    endereco: montarEndereco({ logradouro, numero, complemento, bairro, municipio, uf, cep }),
    fonte: "receitaws",
  };
};

const fromOpenCnpj = (raw: any, cnpj: string): CnpjLookupResult | null => {
  const razao = texto(raw?.razao_social);
  if (!razao) return null;
  const cnaeObj = raw?.cnae_principal || {};
  const logradouro = [texto(raw?.tipo_logradouro), texto(raw?.logradouro)].filter(Boolean).join(" ");
  const numero = texto(raw?.numero);
  const complemento = texto(raw?.complemento);
  const bairro = texto(raw?.bairro);
  const municipio = texto(raw?.municipio);
  const uf = texto(raw?.uf);
  const cep = texto(raw?.cep).replace(/\D/g, "");
  return {
    cnpj,
    razao_social: razao,
    nome_fantasia: texto(raw?.nome_fantasia),
    cnae_fiscal: digitosCnae(cnaeObj.codigo || cnaeObj.code || raw?.cnae_fiscal),
    cnae_fiscal_descricao: texto(cnaeObj.descricao || cnaeObj.description || raw?.cnae_fiscal_descricao),
    logradouro,
    numero,
    complemento,
    bairro,
    municipio,
    uf,
    cep,
    endereco: montarEndereco({ logradouro, numero, complemento, bairro, municipio, uf, cep }),
    fonte: "opencnpj",
  };
};

type Provider = {
  name: string;
  url: (cnpj: string) => string;
  parse: (json: any, cnpj: string) => CnpjLookupResult | null;
};

const PROVIDERS: Provider[] = [
  {
    name: "minhareceita",
    url: (cnpj) => `https://minhareceita.org/${cnpj}`,
    parse: (json, cnpj) => fromBrasilShape(json, "minhareceita", cnpj),
  },
  {
    name: "brasilapi",
    url: (cnpj) => `https://brasilapi.com.br/api/cnpj/v1/${cnpj}`,
    parse: (json, cnpj) => fromBrasilShape(json, "brasilapi", cnpj),
  },
  {
    name: "opencnpj",
    url: (cnpj) => `https://api.opencnpj.org/${cnpj}`,
    parse: fromOpenCnpj,
  },
  {
    name: "cnpja",
    url: (cnpj) => `https://open.cnpja.com/office/${cnpj}`,
    parse: fromCnpja,
  },
  {
    name: "cnpj.ws",
    url: (cnpj) => `https://publica.cnpj.ws/cnpj/${cnpj}`,
    parse: fromCnpjWs,
  },
  {
    name: "receitaws",
    url: (cnpj) => `https://www.receitaws.com.br/v1/cnpj/${cnpj}`,
    parse: fromReceitaWs,
  },
];

const fetchJson = async (url: string, timeoutMs: number, signal?: AbortSignal) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const onAbort = () => controller.abort();
  signal?.addEventListener("abort", onAbort);
  try {
    const response = await fetch(url, {
      method: "GET",
      headers: {
        Accept: "application/json",
        "User-Agent": "SegDoc-CNPJ-Lookup/1.0",
      },
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    return await response.json();
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", onAbort);
  }
};

/**
 * Tenta as APIs em paralelo e devolve a primeira resposta válida.
 * Se todas falharem, encerra com erro agregando as causas.
 */
export const lookupCnpj = async (rawCnpj: string): Promise<CnpjLookupResult> => {
  const cnpj = normalizeCnpjDigits(rawCnpj);
  if (!isValidCnpj(cnpj)) {
    throw Object.assign(new Error("CNPJ inválido."), { status: 400 });
  }

  const errors: string[] = [];
  const controller = new AbortController();

  const tasks = PROVIDERS.map(async (provider) => {
    try {
      const json = await fetchJson(provider.url(cnpj), 8_000, controller.signal);
      const parsed = provider.parse(json, cnpj);
      if (!parsed?.razao_social) throw new Error("Resposta sem razão social");
      return parsed;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      errors.push(`${provider.name}: ${message}`);
      throw error;
    }
  });

  try {
    const result = await Promise.any(tasks);
    controller.abort();
    return result;
  } catch {
    const detail = errors.slice(0, 4).join("; ");
    throw Object.assign(
      new Error(
        detail
          ? `Não foi possível consultar o CNPJ nas APIs disponíveis (${detail}).`
          : "Não foi possível consultar o CNPJ.",
      ),
      { status: 502 },
    );
  }
};
