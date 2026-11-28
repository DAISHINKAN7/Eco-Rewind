// Plain-language definitions for the specialist terms used across the site. Each entry states what the term means in THIS
// project (with the file where it is implemented), not a textbook definition.
export type Entry = { term: string; short: string; long?: string; src?: string };

export const GLOSSARY: Record<string, Entry> = {
  ndvi: { term: "NDVI", short: "Normalised Difference Vegetation Index: (NIR − Red) / (NIR + Red), from −1 to 1. Higher means greener, denser vegetation; open water is below 0.",
    long: "Healthy Barataria marsh sits around 0.4–0.8. NDVI measures greenness, not biomass, carbon or soil loss.", src: "src/ecorewind/data/masks.py" },
  deficit: { term: "Deficit", short: "Counterfactual NDVI minus observed NDVI. A positive deficit means the marsh was less green than the model estimates it would have been without the storm.",
    long: "Negative values mean greener than expected. The deficit is an estimate: it inherits every error of the counterfactual model, which is why it is only trusted after placebo tests.", src: "scripts/placebo_verdict.py" },
  counterfactual: { term: "Counterfactual", short: "A forecast of what each pixel would have looked like had the hurricane not happened, made only from data before the storm.",
    long: "It is never observed: it is a model's estimate, with an uncertainty interval. Synthetic control additionally uses post-storm observations of less-exposed donor pixels.", src: "src/ecorewind/models/" },
  blocking: { term: "Spatial blocking", short: "Splitting the map into 3.84 km squares and assigning whole squares to training, calibration or test, instead of individual pixels.",
    long: "Five folds; each test fold is predicted by models that never saw any pixel inside it.", src: "configs/phase1.yaml" },
  leakage: { term: "Spatial leakage", short: "When test pixels sit next to training pixels, a model can score well by copying its neighbours rather than by forecasting.",
    long: "EcoRewind v1 split pixels at random and reported R² 0.901; v2 separates folds with 640 m buffers that are excluded from both sides.", src: "src/ecorewind/data/blocks.py" },
  buffer: { term: "Buffer", short: "A 640 m strip around test and calibration blocks that no model trains on, so the nearest training pixel is at least 640 m away.", src: "configs/phase1.yaml" },
  conformal: { term: "Split-conformal interval", short: "A 90 % prediction interval widened by the error quantile measured on a separate calibration fold, so that roughly 90 % of undisturbed observations fall inside.",
    long: "Calibrated only on storm-free (placebo) windows. It describes forecast error in calm conditions; it is not a measurement of ecological truth and does not make the counterfactual observed.", src: "src/ecorewind/eval/conformal.py" },
  placeboTime: { term: "Placebo in time", short: "Re-running a model with a fake landfall date in a calm year (no storm within 200 km in NOAA HURDAT2). A real effect must exceed the 95th percentile of these fake 'effects'.",
    long: "Pre-registered primary statistic: mean deficit over quarters 1–3 after landfall. Lead 0 (just after landfall) is a secondary analysis added by amendment A2.", src: "scripts/placebo_verdict.py" },
  placeboSpace: { term: "Placebo in space", short: "Checking the least-exposed 20 % of blocks (farthest from the coast): storm damage there should be close to zero, inside the range seen in calm years.", src: "scripts/placebo_verdict.py" },
  hurdat2: { term: "HURDAT2", short: "NOAA National Hurricane Center's best-track database: 6-hourly storm positions, winds and pressures. Used to vet placebo years and as independent evidence.", src: "scripts/external_evidence.py" },
  rho: { term: "Spearman ρ", short: "Rank correlation (−1 to 1) between block-level deficit and an exposure measure. Damage should fall with distance to the storm track, so ρ should be negative." },
  lead: { term: "Lead", short: "How many quarters after the cutoff a forecast is for. Lead 0 = the post-landfall part of the storm quarter; leads 1–3 = the first three full quarters." },
  sarGate: { term: "SAR-gated attention", short: "EcoTransformer v2 adds Sentinel-1 radar through a learned gate that decides, per patch, how much radar to mix into the optical features. Radar sees through cloud.", src: "src/ecorewind/models/deep/nets.py" },
  r2: { term: "R²", short: "Share of variance explained, on held-out blocks in storm-free windows. 1 is perfect; 0 equals predicting the mean; negative is worse than the mean." },
  prereg: { term: "Pre-registration", short: "Hypotheses, placebo windows, statistics and pass rules written into configs/preregistration.yaml before the tests were run; later changes are logged amendments (A1–A5).", src: "configs/preregistration.yaml" },
  toa: { term: "TOA", short: "Top-of-atmosphere reflectance (no atmospheric correction). The 10 m Sentinel-2 series uses TOA because surface reflectance is missing for about half the scenes before 2017; TOA NDVI reads lower than surface-reflectance NDVI.", src: "reports/phase_0_report.md" },
  hls: { term: "HLS", short: "NASA Harmonized Landsat Sentinel-2: atmospherically corrected 30 m surface reflectance combining Landsat 8/9 and Sentinel-2. Used for the 30 m track.", src: "docs/DATA.md" },
};
