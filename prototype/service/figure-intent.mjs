// Shared by the composer and the queue. The server always parses the original
// message again. Do not infer a climate field from an unrelated run panel.
export const publicRun =
  "Plot NextGEMS ngc3028 daily global temperature and area above 300 K in 2023";
export const examples = {
  rain: "Plot zonal mean precipitation for 1961–1990 and 1991–2020",
  icon: "Plot global ICON temperature in 2023",
  map: "Map ERA5 annual mean temperature for 2023",
  gems: publicRun,
};
// One ordered list for onboarding, Agent cards and profile labels.
export const modelExamples = [
  {
    kind: "mpi",
    label: "CMIP6 · MPI-ESM1-2-LR",
    detail: "1961–2020 · simulated precipitation vs NCEP/NCAR reanalysis",
    question:
      "Compare NCEP and MPI model zonal mean precipitation for 1961–1990 and 1991–2020",
  },
  {
    kind: "ifs",
    label: "EERIE · IFS-FESOM2-SR",
    detail: "2023 · monthly global temperature from two simulated members",
    question: "Plot IFS-FESOM2-SR monthly global temperature in 2023",
  },
];
export const figureExamples = [
  {
    kind: "map",
    label: "ERA5 · Annual temperature map",
    outputs: "Global annual mean 2 m air temperature by cell",
    topic: "ERA5 temperature maps",
    detail: "2023 world map · 12,288 equal-area cells",
    question: examples.map,
  },
  {
    kind: "gems",
    label: "NextGEMS · ngc3028",
    outputs: "Daily global 2 m temperature and area above 300 K",
    topic: "NextGEMS daily temperature",
    detail: "2021–2024 · daily global mean and area above 300 K",
    question: examples.gems,
  },
  {
    kind: "icon",
    label: "EERIE ICON · SSP2-4.5",
    outputs: "Monthly global mean 2 m air temperature for both r2 and r3, plus their difference",
    topic: "ICON simulations",
    detail: "2016–2030 · two monthly global temperature series",
    question: examples.icon,
  },
  {
    kind: "rain",
    label: "NCEP/NCAR · Precipitation",
    outputs: "Zonal mean precipitation by latitude for each period, plus their difference",
    topic: "Precipitation by latitude",
    detail: "1961–2020 · annual maps, timelines and latitude profiles",
    question: examples.rain,
  },
];
export const sourceQuestions = {
  rain: "Which dataset and precipitation variable should the zonal mean use?",
  map: "Do you have temperature observation data for the ERA5 map?",
  icon: "What EERIE data do you have for ICON temperature?",
  gems: "What NextGEMS data do you have for ngc3028?",
};

// Keep literature searches and requests about other fields on the research path.
export function sourceIntent(input) {
  const q = input
    .toLowerCase()
    .trim()
    .replace(/\berrie\b/g, "eerie");
  const preset = Object.keys(sourceQuestions).find(
    (k) => sourceQuestions[k].toLowerCase() === q,
  );
  if (preset) return preset;
  if (
    !/^(?:what|which|do (?:you|we) have|is there)\b/.test(q) ||
    /\b(?:papers?|references?|studies|cite|compare|plot|wind|ocean|salinity|ice|cmip\d*|\d{4})\b/.test(
      q,
    )
  )
    return;
  if (/\bifs[- ]fesom(?:2(?:-sr)?)?\b/.test(q)) return "ifs";
  if (/\beerie\b/.test(q) && /\b(?:data|datasets?|available)\b/.test(q))
    return "icon";
  if (
    /\btemperature\b/.test(q) &&
    /\b(?:observations?|observational|stations?)\b/.test(q)
  )
    return "map";
  if (/\bngc3028\b/.test(q) && /\b(?:data|available)\b/.test(q)) return "gems";
  if (
    /\bzonal\b/.test(q) &&
    /\bprecipitation\b/.test(q) &&
    /\b(?:variable|dataset)\b/.test(q)
  )
    return "rain";
}
// This snapshot has one spatial and temporal resolution. An unrecognized
// region, statistic, model or threshold must never become a global result.
const dailyTerms = new Set(
  (
    "plot plots graph draw chart visualize visualise figure show give make create render display " +
    "nextgems ngc3028 dkrz waterpark daily global mean average simulated simulation run data " +
    "temperature temperatures air surface tas area percent percentage fraction share days series time " +
    "in for of from on to the a an with by using and as also then me can could you please it this " +
    "now instead same what about repeat use switch do change year full calendar kelvin celsius " +
    "write draft caption paper manuscript methods results section limitations"
  ).split(" "),
);
function dailySelection(q) {
  const rest = q
    .replace(/\b(?:above|over|threshold)\s+300\s*(?:k|kelvin)\b/g, " ")
    .replace(/\b(?:2\s*m|20\d\d)\b/g, " ");
  return rest.split(/[\s,.?!()-]+/).every((w) => !w || dailyTerms.has(w));
}
// A rejected import is provenance, not a reply or an executable selection.
const excludedRain = {
  source: "DKRZ Waterpark ERA5 monthly precipitation",
  field: "pr in Waterpark",
  originalField: "total_precipitation (tp) in the Copernicus Climate Data Store",
  period: [1961, 2020],
  check: "Earlier import audit against the hourly stream, in mm/day",
  tolerance: 0.05,
  exceeded: 207,
  comparisons: 8640,
  maximumDifference: 0.15146,
};

export const unavailableRain = {
  issue: "The local ERA5 snapshot contains 2023 temperature only.",
  excluded: excludedRain,
};

export function requestsExcludedRain(input) {
  return (
    /\bera[ -]?5\b/i.test(input) &&
    /\b(?:pr|tp|prate|precipitation|rainfall|rain)\b/i.test(input)
  );
}

export function figureIntent(input, previous) {
  const q = input
    .toLowerCase()
    .trim()
    .replace(/\bssp[ -]?2[- ]?4\.5\b/g, "ssp245")
    .replace(/°\s*c\b/g, " celsius")
    .replace(/°\s*f\b/g, " fahrenheit")
    .replace(/\bin k\b/g, "in kelvin");
  if (
    /^(?:\/|how (?:can|do|to)|why |what (?!about )|explain |don't |do not )/.test(
      q,
    )
  )
    return;
  // Name each year once even when the request repeats a period in its
  // comparison clause ("... for 1961–1989 and 1990–1995, with the ... minus").
  const years = [
    ...new Set(
      [...q.matchAll(/\b(?:1\d{3}|2\d{3})\b/g)].map((m) => Number(m[0])),
    ),
  ];
  const follow =
    previous &&
    /^(?:please |\d{4}\b|and |now |instead |same |what about |repeat |use |show |for |from |switch |make |do |change |in |write |draft )/.test(
      q,
    );
  const paper = /\b(?:caption|paper|manuscript|methods|results section)\b/.test(
    q,
  );
  const plot =
    /\b(?:plots?|graph|chart|draw|visuali[sz]e|figure|map|profile)\b/.test(q);
  const namesRun = /\b(?:nextgems|ngc\d+)\b/.test(q);
  if (
    (namesRun && plot) ||
    (!namesRun &&
      previous?.kind === "gems" &&
      follow &&
      !/\b(?:icon|era5|rain|precipitation|ncep)\b/.test(q) &&
      (paper || years.length || plot || /kelvin|celsius/.test(q)))
  ) {
    const dates = years.length
      ? years
      : previous?.kind === "gems"
        ? previous.years
        : [];
    const supported =
      (!namesRun ||
        (/\bngc3028\b/.test(q) && /\b(?:temperatures?|tas|area)\b/.test(q))) &&
      dailySelection(q);
    if (!supported || dates.length !== 1 || dates[0] < 2021 || dates[0] > 2024)
      return {
        ...(supported
          ? {
              pending: {
                kind: "gems",
                years: [],
                unit: /celsius/.test(q) ? "°C" : "K",
              },
            }
          : {}),
        issue:
          "For NextGEMS, choose ngc3028 daily global temperature and area above 300 K for one full year from 2021 to 2024.",
      };
    const unit = /kelvin/.test(q)
      ? "K"
      : /celsius/.test(q)
        ? "°C"
        : previous?.kind === "gems"
          ? previous.unit
          : "K";
    return { kind: "gems", years: dates, unit, paper };
  }
  if (
    !plot &&
    !(
      follow &&
      (paper ||
        years.length ||
        /\b(?:difference|delta|kelvin|celsius)\b/.test(q))
    )
  )
    return;
  const rain =
    /\b(?:pr|prate|precipitation|rainfall|rain)\b/.test(q) ||
    requestsExcludedRain(q);
  const temp = /\b(?:temperature|temperatures|tas|tas_gmean)\b/.test(q);
  const icon = /\b(?:icon|e[er]rie|ssp245|tas_gmean)\b/.test(q);
  const map = /\bmap\b/.test(q);
  const era = /\bera[ -]?5\b/.test(q);
  const kind = rain
    ? "rain"
    : temp && icon
      ? "icon"
      : temp && (map || era)
        ? "map"
        : follow &&
            previous.kind !== "gems" &&
            (!temp || previous.kind !== "rain")
          ? previous.kind
          : null;
  if (!kind) {
    if (temp && years.length && !/\br[0-9]+\b/.test(q))
      return {
        issue:
          "Choose ICON for monthly global temperatures or ERA5 for the 2023 annual temperature map.",
      };
    return;
  }
  if (kind === "rain" && era) return { ...unavailableRain };
  const issue = (message) => ({ issue: message });
  if (
    /\b(?:cmip\d*|trmm|ncep[ -]?2|gpcp|chirps|gpcc|d3hp003|fesom\d*|stations?|observed|observational|observations?|gpm|imerg|cru|historical|ssp585|era5-land)\b/.test(
      q,
    ) ||
    (/\b(?:ncep|ncar)\b/.test(q) && kind !== "rain") ||
    /\breanalysis[ -]?2\b/.test(q) ||
    (era && icon) ||
    (temp && rain) ||
    (icon && kind !== "icon") ||
    (era && kind === "icon")
  )
    return issue(
      "That source or combination is outside the loaded figures. Choose NCEP/NCAR Reanalysis 1 for zonal precipitation, ERA5 for the 2023 temperature map, or EERIE ICON SSP2-4.5 for monthly global temperature.",
    );
  if (
    (map && kind !== "map") ||
    (kind === "map" && /\b(?:series|monthly|zonal)\b/.test(q)) ||
    (kind === "icon" && /\b(?:zonal|daily|annual)\b/.test(q))
  )
    return issue(
      "ICON has monthly global means for two members. The spatial temperature field covers ERA5 in 2023. Precipitation is available as annual zonal means. Which of those should I plot?",
    );
  if (
    /\b(?:seasonal|season|summer|winter|monsoon|djf|mam|jja|son|january|february|march|april|may|june|july|august|september|october|november|december|anomal\w*|trend|regional|local|india|indian|europe|asia|africa|arctic|antarctic|brazil|america|australia|pacific|atlantic|hemisphere|ocean|land|sea|sst|fahrenheit|daily|hourly|wind|humidity|snow|forecast|future|confidence|significance|median|r[123]i\d\w*)\b/.test(
      q,
    ) ||
    (kind === "rain" &&
      /\b(?:monthly|total|accumulated|time series|meridional)\b/.test(q))
  )
    return issue(
      "That selection or statistic needs other inputs. I can plot global monthly ICON temperatures, the 2023 ERA5 annual map or whole-year NCEP/NCAR precipitation profiles.",
    );
  if (
    /\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|tasmax|tasmin|minimum|maximum|ssp(?!245)\d+|r[123]|hadgem\w*|merra\w*|era-interim|jra\w*)\b|\d{4}-\d\d\b|\d+°[ns]/.test(
      q,
    )
  )
    return issue(
      "Choose a whole-year comparison on the available grids. I cannot subset those months, regions or members.",
    );
  if (kind === "map" && /\b(?:delta|difference)\b/.test(q))
    return issue(
      "Only one year is available for this map. A difference needs two aligned fields.",
    );
  if (
    kind === "rain" &&
    /\b(?:kelvin|celsius|inch|inches|yearly total|monthly total)\b/.test(q)
  )
    return issue("Zonal precipitation is available in mm/day.");
  const prior = follow && previous.kind === kind ? previous : undefined;
  let dates = years.length ? years : prior?.years || [];
  // A follow-up that names one later period keeps the earlier baseline from
  // the prior rainfall figure and ends it the year before the new period
  // starts, so the comparison stays ordered and non-overlapping.
  if (kind === "rain" && years.length === 2 && prior?.years?.length === 4) {
    const [a, b] = years;
    const start = prior.years[0];
    if (a > start && b >= a && b <= 2020) dates = [start, a - 1, a, b];
  }
  if (
    kind === "rain" &&
    (dates.length !== 4 ||
      dates.some((y) => y < 1961 || y > 2020) ||
      dates[1] < dates[0] ||
      dates[3] < dates[2] ||
      dates[1] >= dates[2])
  )
    return {
      pending: { kind, years: [] },
      ...issue(
        "Choose two ordered, non-overlapping periods within 1961–2020 for NCEP/NCAR precipitation. For example, 1961–1990 and 1991–2020.",
      ),
    };
  if (
    kind === "icon" &&
    (dates.length !== 1 || dates[0] < 2016 || dates[0] > 2030)
  )
    return {
      pending: { kind, years: [] },
      ...issue(
        "Which complete year from 2016 to 2030 should I use for the two EERIE ICON SSP2-4.5 members?",
      ),
    };
  if (kind === "map" && (dates.length !== 1 || dates[0] !== 2023))
    return {
      pending: { kind, years: [] },
      ...issue(
        "I have a complete annual ERA5 temperature map for 2023. Use 2023 to plot it.",
      ),
    };
  const unit =
    kind === "rain"
      ? "mm/day"
      : /\bkelvin\b|\bin k\b/.test(q)
        ? "K"
        : /celsius|°c/.test(q)
          ? "°C"
          : prior?.unit || "°C";
  return { kind, years: dates, unit, paper };
}

const acceptedOffer =
  /^(?:(?:yes|yeah|yep|yup|sure|ok(?:ay)?|alright|right|sounds good|why not)(?:[,\s]+(?:please|then))?(?:[,\s]+(?:do (?:that|it)|go ahead(?: and do (?:that|it))?|let'?s do (?:that|it)|(?:render|plot|show|make|draw) (?:it|that)|that one|that(?:'s| is) (?:the one|what i (?:mean|want))))?|(?:please\s+)?(?:do(?: (?:that|it))?|go ahead(?: and do (?:that|it))?|let'?s do (?:that|it)|(?:render|plot|show|make|draw) (?:it|that)|that one|that(?:'s| is) (?:the one|what i (?:mean|want)))(?: please)?)$/i;

function offerIntent(clause, unit = "") {
  const q = String(clause)
    .toLowerCase()
    .replace(/`/g, "")
    .replace(/[–—]/g, "-")
    .replace(/\([^()]*\)/g, " ")
    .replace(/\[[^\]]*\]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (
    !/\b(?:render(?:s|ed|ing)?|plot(?:s|ted|ting)?|draw(?:s|n|ing)?|chart(?:s|ed|ing)?|map(?:s|ped|ping)?|show(?:s|n|ing)?|display(?:s|ed|ing)?|visuali[sz](?:e|es|ed|ing)|mak(?:e|es|ing)|creat(?:e|es|ing))\b/.test(
      q,
    ) ||
    /\b(?:or|either)\b/.test(q) ||
    /\b(?:only|just)\s+r[123]\b|\br[123]\s+only\b/.test(q) ||
    // A regional, seasonal or derived offer cannot be replayed as the global
    // figure. Never silently widen a narrower selection.
    /\b(?:india|indian|regional|local|europe|asia|africa|arctic|antarctic|brazil|america|australia|pacific|atlantic|hemisphere|ocean|land|sea|seasonal|season|summer|winter|monsoon|djf|mam|jja|son|anomal\w*|trend)\b/.test(
      q,
    )
  )
    return;
  const families = [
    /\b(?:nextgems|ngc3028)\b/.test(q),
    /\bera[ -]?5\b/.test(q),
    /\b(?:precipitation|rainfall|rain|prate|ncep|ncar)\b/.test(q),
    /\b(?:eerie|icon|tas_gmean|ssp245|ssp2-4\.5)\b/.test(q),
  ].filter(Boolean).length;
  if (families !== 1) return;
  const members = new Set([...q.matchAll(/\br([123])\b/g)].map((m) => m[1]));
  if (members.size && !(members.has("2") && members.has("3"))) return;
  const years = [
    ...new Set(
      [...q.matchAll(/\b(?:1\d{3}|2\d{3})\b/g)].map((m) => Number(m[0])),
    ),
  ];
  let request;
  if (/\b(?:nextgems|ngc3028)\b/.test(q)) {
    if (years.length !== 1) return;
    request = `Plot NextGEMS ngc3028 daily global temperature and area above 300 K in ${years[0]}${unit}`;
  } else if (/\bera[ -]?5\b/.test(q) && /\b(?:map|temperature)\b/.test(q)) {
    if (years.length !== 1) return;
    request = `Map ERA5 annual mean temperature for ${years[0]}${unit}`;
  } else if (
    /\b(?:precipitation|rainfall|rain|prate)\b/.test(q) &&
    /\b(?:zonal|ncep|ncar)\b/.test(q)
  ) {
    if (years.length !== 4) return;
    request = `Plot zonal mean precipitation for ${years[0]}-${years[1]} and ${years[2]}-${years[3]}`;
  } else if (
    /\b(?:eerie|icon|tas_gmean|ssp245|ssp2-4\.5)\b/.test(q) &&
    /\b(?:temperature|tas|tas_gmean|global|monthly|line|mean)\b/.test(q)
  ) {
    if (years.length !== 1) return;
    request = `Plot global ICON temperature in ${years[0]}${unit}`;
  } else return;
  const spec = figureIntent(request);
  return spec && !spec.issue ? spec : undefined;
}

// Resolve a short acceptance ("do that") only against an explicit figure
// offer from the previous answer. Never invent a selection from prose that
// asks the researcher to choose between options or names an unsupported subset.
export function confirmationIntent(input, offered) {
  if (!offered) return;
  const text = String(input || "")
    .trim()
    .replace(/[.!]+$/, "")
    .trim();
  const source = String(offered).trim();
  // The card question itself is offered as the next editable prompt.
  if (!text || (text !== source && !acceptedOffer.test(text))) return;
  const unit = /\bkelvin\b|\bin k\b/i.test(source)
    ? " in kelvin"
    : /celsius|°\s*c/i.test(source)
      ? " in celsius"
      : "";
  for (const clause of source.split(/(?:[!?;\n]|\.(?=\s|$))+/)) {
    const spec = offerIntent(clause, unit);
    if (spec) return spec;
  }
}

export const portals = [
  {
    title: "Copernicus Climate Data Store",
    description: "ERA5 and other climate datasets",
    url: "https://cds.climate.copernicus.eu",
  },
  {
    title: "DKRZ STAC Browser",
    description: "Collections and assets",
    url: "https://swift.dkrz.de/v1/dkrz_7fa6baba-db43-4d12-a295-8e3ebb1a01ed/apps/stac-browser/index.html#/?.language=en",
  },
  {
    title: "CMIP7 Rapid Evaluation Framework",
    description: "Methods and diagnostic workflows",
    url: "https://wcrp-cmip.org/cmip-phases/cmip7/rapid-evaluation-framework/#using_the_ref",
  },
  {
    title: "ESGF at ORNL",
    description: "Search model output by experiment, variable and member",
    url: "https://esgf-node.ornl.gov/search",
  },
  {
    title: "CMIP7 availability",
    description: "Published models, experiments and coverage",
    url: "https://www.climate-resource.com/tools/esm-model/cmip7-availability",
  },
  {
    title: "REF dashboard",
    description: "Browse computed evaluation metrics",
    url: "https://dashboard.climate-ref.org",
  },
];
