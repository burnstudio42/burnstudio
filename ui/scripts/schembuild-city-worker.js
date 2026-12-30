self.window = self;
importScripts(
  'schembuild-data.js',
  'schembuild-plan.js',
  'schembuild-city-materials.js',
  'schembuild-city-fluids.js',
  'schembuild-city-plan-v2.js',
  'schembuild-city-v2.js',
  'schembuild-city.js'
);
let activeRev = 0;
// One bounded, disposable snapshot. A storage failure simply forces a fresh build.
async function terrainCache() {
  const db = await new Promise((resolve,reject) => {
    const req = indexedDB.open('burnstudio-city-terrain',1);
    req.onupgradeneeded = () => req.result.createObjectStore('cache');
    req.onerror = () => reject(req.error);
    req.onsuccess = () => resolve(req.result);
  });
  const resume = await new Promise(resolve => {
    const req = db.transaction('cache').objectStore('cache').get('last');
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => resolve(null);
  });
  return { resume, checkpoint(data) {
    try { db.transaction('cache','readwrite').objectStore('cache').put(data,'last'); }
    catch { /* Optional acceleration only. */ }
  }};
}
onmessage = async ({ data }) => {
  const rev = data?.__rev ?? 0;
  const spec = data?.__spec ?? data;
  const op = data?.__op ?? 'generate';
  activeRev = rev;
  try {
    if (op === 'meshSection') {
      // Lightweight incremental section meshing handled on demand if worker holds world.
      postMessage({ rev, error: 'Unsupported worker op' });
      return;
    }
    const cache = spec?.type === SchemCity.typeV2 && spec.site?.size >= 256
      ? await terrainCache().catch(() => ({})) : {};
    const w = SchemCity.generate(
      spec,
      (stage, done, total) => postMessage({ rev, stage, done, total }),
      { ...cache, shouldCancel: () => rev !== activeRev, stage: data?.__stage }
    );
    if (rev !== activeRev) return;
    const isV2 = !!w.isV2;
    const parts = SchemCity.overview(w, null, { tiles: data.__tiles });
    const { p, sites, warnings, spawn, palette, chunks, attributes } = w;
    const transfer = [...chunks.values(), ...parts.values()].flat().map((a) => a.buffer);
    const msg = {
      rev,
      isV2,
      p,
      sites,
      warnings,
      spawn,
      palette,
      chunks,
      parts,
      attributes
    };
    if (isV2) {
      Object.assign(msg, {
        issues: w.issues,
        spawnTarget: w.spawnTarget,
        spawnMeta: w.spawnMeta,
        waterZones: w.waterZones,
        fluidRepair: w.fluidRepair,
        validation: w.validation,
        completedStages: w.completedStages,
        inputHash: w.inputHash
      });
    } else if (self.SchemCityFluids && self.SchemCityPlanV2) {
      // Read-only audit for v1 worlds without mutating any blocks!
      const audit = self.SchemCityFluids.inspect(w);
      msg.fluidAudit = {
        ok: audit.ok,
        sources: audit.sources,
        openSide: audit.openSide,
        openBelow: audit.openBelow,
        mapEdge: audit.mapEdge,
        fountainJets: audit.fountainJets,
        breachCount: audit.breaches.length,
        breaches: audit.breaches.slice(0, 32)
      };
    }
    postMessage(msg, transfer);
  } catch (e) {
    postMessage({ rev, error: e.message || String(e) });
  }
};
