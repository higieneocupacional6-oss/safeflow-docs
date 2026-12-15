import pg from "pg";
import { readFileSync } from "fs";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
for (const line of readFileSync(resolve(root, ".env"), "utf8").split(/\r?\n/)) {
  const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^['"]|['"]$/g, "");
}
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
const docId = "99e470b8-d6c9-4b63-b2e8-887bf0f1d7a6";

const r = await pool.query(
  `SELECT a.id, a.setor_id, a.funcao_id, a.tipo_documento, a.colaborador, a.codigo_esocial,
          a.data_avaliacao::text AS data_av, a.resultado, a.agente_id, a.tecnica_id,
          a.descricao_avaliacao, a.fonte_geradora, a.tipo_agente,
          (SELECT count(*)::int FROM ltcat_av_resultados x WHERE x.avaliacao_id=a.id) AS n_res,
          (SELECT count(*)::int FROM ltcat_av_componentes x WHERE x.avaliacao_id=a.id) AS n_comp,
          (SELECT count(*)::int FROM ltcat_av_equipamentos x WHERE x.avaliacao_id=a.id) AS n_eq,
          (SELECT count(*)::int FROM ltcat_av_epi_epc x WHERE x.avaliacao_id=a.id) AS n_epi,
          s.nome_setor, f.nome_funcao
   FROM ltcat_avaliacoes a
   LEFT JOIN setores s ON s.id=a.setor_id
   LEFT JOIN funcoes f ON f.id=a.funcao_id
   WHERE a.documento_id=$1
   ORDER BY a.created_at`,
  [docId],
);
console.log(JSON.stringify(r.rows, null, 2));

const res = await pool.query(
  `SELECT * FROM ltcat_av_resultados WHERE avaliacao_id = ANY($1::uuid[])`,
  [r.rows.map((x) => x.id)],
);
console.log("RESULTADOS", JSON.stringify(res.rows, null, 2));

const comps = await pool.query(
  `SELECT * FROM ltcat_av_componentes WHERE avaliacao_id = ANY($1::uuid[])`,
  [r.rows.map((x) => x.id)],
);
console.log("COMPONENTES", JSON.stringify(comps.rows, null, 2));

await pool.end();
