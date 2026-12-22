/* House Care task library and plan engine.
   CATS lists the kinds of things a house can have. HOUSE, ITEM and CAR hold the task templates.
   plan(S, today) turns the profile, items, cars, history and the owner's changes into a list of tasks with next due dates.
   Pure code: it runs in node for tests (tests/library.test.js). */
(function (root) {
  const pad2 = (n) => String(n).padStart(2, '0');
  const ymd = (d) => d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  const pd = (s) => { const [y, m, d] = String(s).split('-').map(Number); return new Date(y, m - 1, d || 1); };
  const addD = (s, n) => { const d = pd(s); d.setDate(d.getDate() + n); return ymd(d); };
  const addM = (s, n) => {
    const d = pd(s), day = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + Math.round(n));
    const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(); d.setDate(Math.min(day, last)); return ymd(d);
  };
  const days = (a, b) => Math.round((pd(b) - pd(a)) / 864e5);
  const monthEnd = (s) => { if (!s) return ''; const [y, m] = s.split('-').map(Number); return ymd(new Date(y, m, 0)); }; // stickers and cards run to the end of the month
  const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || '');
  // A year typed alone ("2019") counts as July 1 of that year.
  const asDate = (s) => { s = String(s || '').trim(); if (isDate(s)) return s; if (/^\d{4}-\d{2}$/.test(s)) return s + '-01'; if (/^(19|20)\d{2}$/.test(s)) return s + '-07-01'; return ''; };

  // Kinds of things. life = typical years before replacement (shown on the item, not a task).
  const CATS = {
    furnace: { name: 'Furnace', group: 'Heating and cooling', life: [15, 20] },
    boiler: { name: 'Boiler', group: 'Heating and cooling', life: [15, 30] },
    heatpump: { name: 'Heat pump', group: 'Heating and cooling', life: [10, 15] },
    ac: { name: 'Central AC', group: 'Heating and cooling', life: [12, 15] },
    minisplit: { name: 'Mini-split', group: 'Heating and cooling', life: [12, 20] },
    humidifier: { name: 'Whole-house humidifier', group: 'Heating and cooling', life: [10, 15] },
    dehumidifier: { name: 'Dehumidifier', group: 'Heating and cooling', life: [5, 10] },
    waterheater: { name: 'Water heater (tank)', group: 'Plumbing', life: [8, 12] },
    tankless: { name: 'Water heater (tankless)', group: 'Plumbing', life: [15, 20] },
    sump: { name: 'Sump pump', group: 'Plumbing', life: [7, 10] },
    softener: { name: 'Water softener', group: 'Plumbing', life: [10, 15] },
    waterfilter: { name: 'Water filter system', group: 'Plumbing', life: [10, 15] },
    washer: { name: 'Washer', group: 'Appliances', life: [10, 13] },
    dryer: { name: 'Dryer', group: 'Appliances', life: [10, 13] },
    fridge: { name: 'Refrigerator', group: 'Appliances', life: [10, 15] },
    dishwasher: { name: 'Dishwasher', group: 'Appliances', life: [9, 12] },
    range: { name: 'Stove or range', group: 'Appliances', life: [13, 15] },
    hood: { name: 'Range hood or over-range microwave', group: 'Appliances', life: [10, 15] },
    disposal: { name: 'Garbage disposal', group: 'Appliances', life: [8, 12] },
    garagedoor: { name: 'Garage door opener', group: 'Outside', life: [10, 15] },
    generator: { name: 'Generator', group: 'Outside', life: [15, 25] },
    other: { name: 'Something else', group: 'Other' },
  };

  // Template fields: k key, t title, area, every [n,'mo'|'w'|'y'], on [[month,day],...] = best time, mi = miles,
  // who DIY|Pro|DIY or pro, min = minutes, cost [low,high] in dollars, how = one-line tip, when(p,ctx) = applies?
  const HOUSE = [
    { k: 'alarm-test', t: 'Test smoke and CO alarms, check the fire extinguisher gauge', area: 'Safety', every: [1, 'mo'], who: 'DIY', min: 10, cost: [0, 0], how: 'Press each alarm\'s test button. The extinguisher needle should be in the green.' },
    { k: 'alarm-batt', t: 'Replace smoke and CO alarm batteries', late: 330, area: 'Safety', every: [1, 'y'], on: [[11, 1]], who: 'DIY', min: 20, cost: [10, 30], how: 'Do it when the clocks change. Skip alarms with sealed 10-year batteries.', when: (p) => p.alarms !== 'sealed' },
    { k: 'alarm-replace', t: 'Replace smoke and CO alarms', area: 'Safety', every: [10, 'y'], who: 'DIY', min: 60, cost: [100, 300], how: 'Alarms wear out after about 10 years. The date is printed on the back.', since: (p) => asDate(p.alarmsYear) },
    { k: 'kit', t: 'Refresh emergency kit: water, batteries, flashlights, first aid', late: 330, area: 'Safety', every: [1, 'y'], on: [[6, 1]], who: 'DIY', min: 30, cost: [0, 50], how: 'Before storm season.' },
    { k: 'radon', t: 'Test for radon', area: 'Safety', every: [2, 'y'], who: 'DIY', min: 15, cost: [15, 40], how: 'A short-term test kit from a hardware store, placed on the lowest lived-in floor.', when: (p) => p.basement !== 'slab' },
    { k: 'gfci', t: 'Test GFCI outlets (kitchen, baths, garage, outside)', area: 'Safety', every: [6, 'mo'], who: 'DIY', min: 15, cost: [0, 0], how: 'Press TEST, the power should cut, then press RESET.' },
    { k: 'shutoff', t: 'Find and test the main water shutoff valve', late: 330, area: 'Plumbing', every: [1, 'y'], on: [[6, 1]], who: 'DIY', min: 10, cost: [0, 0], how: 'Turn it off and on once so it does not seize when you need it.' },
    { k: 'aerators', t: 'Clean faucet aerators and shower heads', area: 'Plumbing', every: [4, 'mo'], who: 'DIY', min: 30, cost: [0, 0], how: 'Unscrew, soak in vinegar, rinse.' },
    { k: 'caulk-bath', t: 'Check caulk and grout around tubs, showers and sinks', late: 330, area: 'Plumbing', every: [1, 'y'], on: [[2, 1]], who: 'DIY', min: 30, cost: [0, 20], how: 'Re-caulk any gaps so water does not get behind walls.' },
    { k: 'spigot-off', t: 'Shut off and drain outdoor spigots, put hoses away', late: 90, area: 'Plumbing', every: [1, 'y'], on: [[10, 25]], who: 'DIY', min: 20, cost: [0, 0], how: 'Close the inside valve, open the outside tap to drain, before the first hard freeze.', when: (p, c) => c.cold },
    { k: 'spigot-on', t: 'Turn outdoor water back on and check for leaks', area: 'Plumbing', every: [1, 'y'], on: [[4, 1]], who: 'DIY', min: 15, cost: [0, 0], how: 'A split pipe from winter shows up as a leak inside the wall.', when: (p, c) => c.cold },
    { k: 'well-test', t: 'Test well water', area: 'Plumbing', every: [1, 'y'], on: [[5, 1]], who: 'Pro', min: 30, cost: [50, 200], how: 'Bacteria and nitrates every year; a full panel every few years.', when: (p) => p.water === 'well' },
    { k: 'septic', t: 'Pump and inspect the septic tank', area: 'Plumbing', every: [3, 'y'], who: 'Pro', min: 120, cost: [300, 600], how: 'Most tanks need pumping every 3 to 5 years.', when: (p) => p.sewer === 'septic' },
    { k: 'gutters', t: 'Clean gutters and downspouts', late: 60, area: 'Outside', every: [6, 'mo'], on: [[4, 15], [11, 30]], who: 'DIY or pro', min: 120, cost: [0, 250], how: 'After the leaves fall and again in spring. Make sure downspouts carry water away from the house.', when: (p) => p.gutters !== 'no' },
    { k: 'roof-look', t: 'Look over the roof, flashing and chimney from the ground', area: 'Outside', every: [1, 'y'], on: [[4, 1]], who: 'DIY', min: 20, cost: [0, 0], how: 'Binoculars help. Look for missing or curled shingles and loose flashing.' },
    { k: 'roof-pro', t: 'Roofer inspection', area: 'Outside', every: [3, 'y'], on: [[5, 1]], who: 'Pro', min: 60, cost: [150, 400], how: 'Catches small leaks before they rot the deck.' },
    { k: 'exterior', t: 'Check caulk and paint on windows, doors and siding', area: 'Outside', every: [1, 'y'], on: [[5, 1]], who: 'DIY', min: 60, cost: [0, 50], how: 'Seal cracks before summer storms.' },
    { k: 'weatherstrip', t: 'Check weatherstripping and door sweeps', late: 120, area: 'Outside', every: [1, 'y'], on: [[10, 1]], who: 'DIY', min: 30, cost: [0, 40], how: 'Feel for drafts on a windy day.', when: (p, c) => c.cold },
    { k: 'snow', t: 'Get snow gear ready: shovels, ice melt, snow blower', late: 90, area: 'Outside', every: [1, 'y'], on: [[11, 1]], who: 'DIY', min: 30, cost: [0, 60], how: 'Start the snow blower once and add fresh fuel.', when: (p, c) => c.cold },
    { k: 'basement', t: 'Check the basement for leaks and damp spots', late: 180, area: 'Inside', every: [6, 'mo'], on: [[3, 15], [9, 15]], who: 'DIY', min: 15, cost: [0, 0], how: 'Look after a heavy rain, along walls and around pipes.', when: (p) => p.basement === 'finished' || p.basement === 'unfinished' },
    { k: 'attic', t: 'Check the attic for leaks, pests and insulation', late: 150, area: 'Inside', every: [1, 'y'], on: [[10, 15]], who: 'DIY', min: 20, cost: [0, 0], how: 'Look for water stains, droppings and flattened insulation.', when: (p) => p.attic !== 'no' },
    { k: 'deck-check', t: 'Check the deck for loose boards, rails and rot', area: 'Outside', every: [1, 'y'], on: [[4, 15]], who: 'DIY', min: 30, cost: [0, 50], how: 'Push on railings and probe soft spots with a screwdriver.', when: (p) => p.deck === 'wood' || p.deck === 'composite' },
    { k: 'deck-seal', t: 'Clean and seal the deck', area: 'Outside', every: [2, 'y'], on: [[5, 15]], who: 'DIY or pro', min: 480, cost: [100, 1200], how: 'Needs 2 or 3 dry days.', when: (p) => p.deck === 'wood' },
    { k: 'chimney', t: 'Chimney sweep and inspection', late: 120, area: 'Outside', every: [1, 'y'], on: [[9, 1]], who: 'Pro', min: 90, cost: [150, 350], how: 'Before the first fire of the season.', when: (p) => p.fireplace === 'wood' },
    { k: 'gas-fireplace', t: 'Service the gas fireplace', late: 120, area: 'Heating and cooling', every: [1, 'y'], on: [[9, 15]], who: 'Pro', min: 60, cost: [100, 250], how: 'Checks the pilot, gas lines and venting.', when: (p) => p.fireplace === 'gas' },
    { k: 'lawn-spring', t: 'Spring yard cleanup and first lawn feeding', area: 'Yard', every: [1, 'y'], on: [[4, 1]], who: 'DIY or pro', min: 180, cost: [0, 400], how: '', when: (p) => p.lawn !== 'no' },
    { k: 'lawn-seed', t: 'Aerate and overseed the lawn', area: 'Yard', every: [1, 'y'], on: [[9, 10]], who: 'DIY or pro', min: 180, cost: [50, 400], how: 'Early fall is the best time for cool-season grass.', when: (p) => p.lawn !== 'no' },
    { k: 'leaves', t: 'Fall leaf cleanup', area: 'Yard', every: [1, 'y'], on: [[11, 15]], who: 'DIY or pro', min: 240, cost: [0, 500], how: '', when: (p) => p.lawn !== 'no' || p.trees === 'yes' },
    { k: 'trees', t: 'Have big trees checked and pruned', area: 'Yard', every: [2, 'y'], on: [[2, 15]], who: 'Pro', min: 120, cost: [300, 1500], how: 'Late winter, while trees are bare, is the easiest time to see dead limbs.', when: (p) => p.trees === 'yes' },
    { k: 'sprinkler-off', t: 'Winterize sprinklers (blow out the lines)', late: 75, area: 'Yard', every: [1, 'y'], on: [[10, 15]], who: 'Pro', min: 60, cost: [75, 150], how: 'Before the first freeze.', when: (p, c) => p.sprinklers === 'yes' && c.cold },
    { k: 'sprinkler-on', t: 'Start up sprinklers and check each zone', area: 'Yard', every: [1, 'y'], on: [[4, 20]], who: 'DIY or pro', min: 60, cost: [0, 150], how: '', when: (p) => p.sprinklers === 'yes' },
    { k: 'pool-open', t: 'Open the pool', area: 'Yard', every: [1, 'y'], on: [[5, 15]], who: 'Pro', min: 180, cost: [250, 500], how: '', when: (p) => p.pool === 'yes' },
    { k: 'pool-close', t: 'Close the pool for winter', area: 'Yard', every: [1, 'y'], on: [[9, 20]], who: 'Pro', min: 180, cost: [250, 500], how: '', when: (p) => p.pool === 'yes' },
    { k: 'termite', t: 'Termite inspection', area: 'Pests', every: [1, 'y'], on: [[4, 1]], who: 'Pro', min: 60, cost: [0, 150], how: 'Often free with a pest plan. Spring is swarm season.' },
  ];

  // Per item kind. Task keys become "<k>:<item id>".
  const ITEM = {
    furnace: [
      { k: 'filter', t: 'Change the furnace filter', area: 'Heating and cooling', every: [3, 'mo'], who: 'DIY', min: 10, cost: [10, 40], how: 'Note the size printed on the old one. Monthly with pets or allergies.', pets: [1, 'mo'] },
      { k: 'service', t: 'Furnace tune-up', late: 150, area: 'Heating and cooling', every: [1, 'y'], on: [[9, 15]], who: 'Pro', min: 60, cost: [100, 250], how: 'Before the heating season.' },
    ],
    boiler: [
      { k: 'service', t: 'Boiler service', late: 150, area: 'Heating and cooling', every: [1, 'y'], on: [[9, 15]], who: 'Pro', min: 90, cost: [150, 350], how: 'Before the heating season.' },
      { k: 'bleed', t: 'Bleed radiators and check boiler pressure', late: 120, area: 'Heating and cooling', every: [1, 'y'], on: [[10, 15]], who: 'DIY', min: 30, cost: [0, 0], how: 'Cold spots at the top of a radiator mean trapped air.' },
    ],
    heatpump: [
      { k: 'filter', t: 'Change the heat pump filter', area: 'Heating and cooling', every: [3, 'mo'], who: 'DIY', min: 10, cost: [10, 40], how: '', pets: [1, 'mo'] },
      { k: 'service', t: 'Heat pump service', late: 120, area: 'Heating and cooling', every: [6, 'mo'], on: [[4, 15], [9, 15]], who: 'Pro', min: 60, cost: [100, 250], how: 'It runs all year, so it gets checked twice.' },
    ],
    ac: [
      { k: 'service', t: 'AC tune-up', area: 'Heating and cooling', every: [1, 'y'], on: [[4, 15]], who: 'Pro', min: 60, cost: [100, 250], how: 'Before the first hot week.' },
      { k: 'clear', t: 'Clear leaves and plants around the outdoor AC unit', area: 'Heating and cooling', every: [1, 'y'], on: [[5, 1]], who: 'DIY', min: 20, cost: [0, 0], how: 'Keep 2 feet clear on every side.' },
      { k: 'filter', t: 'Change the AC filter', area: 'Heating and cooling', every: [3, 'mo'], who: 'DIY', min: 10, cost: [10, 40], how: 'Skip if it shares the furnace filter.', pets: [1, 'mo'], when: (p, c) => !c.hasFurnace },
    ],
    minisplit: [
      { k: 'filter', t: 'Clean the mini-split filters', area: 'Heating and cooling', every: [1, 'mo'], who: 'DIY', min: 15, cost: [0, 0], how: 'Rinse and let dry.' },
      { k: 'service', t: 'Mini-split service', area: 'Heating and cooling', every: [1, 'y'], on: [[4, 15]], who: 'Pro', min: 60, cost: [150, 300], how: '' },
    ],
    humidifier: [{ k: 'pad', t: 'Replace the humidifier pad', late: 120, area: 'Heating and cooling', every: [1, 'y'], on: [[10, 1]], who: 'DIY', min: 15, cost: [15, 40], how: '' }],
    dehumidifier: [{ k: 'clean', t: 'Clean the dehumidifier filter and bucket', area: 'Inside', every: [1, 'mo'], who: 'DIY', min: 10, cost: [0, 0], how: '' }],
    waterheater: [
      { k: 'flush', t: 'Flush the water heater and test the relief valve', area: 'Plumbing', every: [1, 'y'], who: 'DIY or pro', min: 60, cost: [0, 150], how: 'Drains sediment so it heats better and lasts longer.' },
      { k: 'anode', t: 'Check the water heater anode rod', area: 'Plumbing', every: [3, 'y'], who: 'Pro', min: 45, cost: [50, 250], how: 'A worn rod lets the tank rust from inside.' },
    ],
    tankless: [{ k: 'descale', t: 'Descale the tankless water heater and clean its inlet filter', area: 'Plumbing', every: [1, 'y'], who: 'DIY or pro', min: 60, cost: [0, 200], how: 'More often with hard water.' }],
    sump: [{ k: 'test', t: 'Test the sump pump and its backup', late: 180, area: 'Plumbing', every: [6, 'mo'], on: [[3, 1], [9, 1]], who: 'DIY', min: 10, cost: [0, 0], how: 'Pour a bucket of water in the pit and watch it pump out.' }],
    softener: [
      { k: 'salt', t: 'Add salt to the water softener', area: 'Plumbing', every: [1, 'mo'], who: 'DIY', min: 10, cost: [5, 15], how: '' },
      { k: 'brine', t: 'Clean the softener brine tank', area: 'Plumbing', every: [1, 'y'], who: 'DIY', min: 45, cost: [0, 0], how: '' },
    ],
    waterfilter: [{ k: 'cartridge', t: 'Replace water filter cartridges', area: 'Plumbing', every: [6, 'mo'], who: 'DIY', min: 15, cost: [20, 80], how: '' }],
    washer: [
      { k: 'clean', t: 'Run the washer cleaning cycle and wipe the door seal', area: 'Appliances', every: [1, 'mo'], who: 'DIY', min: 10, cost: [0, 5], how: 'Leave the door open after loads to stop mildew.' },
      { k: 'hoses', t: 'Check washer hoses for bulges or cracks', area: 'Appliances', every: [1, 'y'], who: 'DIY', min: 10, cost: [0, 0], how: 'Burst hoses are a top cause of water damage. Braided steel hoses last longer.' },
      { k: 'hose-new', t: 'Replace washer hoses', area: 'Appliances', every: [5, 'y'], who: 'DIY', min: 30, cost: [20, 50], how: '' },
    ],
    dryer: [{ k: 'vent', t: 'Clean the dryer vent duct to the outside', area: 'Appliances', every: [1, 'y'], who: 'DIY or pro', min: 45, cost: [0, 150], how: 'Lint in the duct is a fire risk. Clean the lint screen every load.' }],
    fridge: [
      { k: 'coils', t: 'Vacuum the refrigerator coils', area: 'Appliances', every: [1, 'y'], who: 'DIY', min: 20, cost: [0, 0], how: 'Every 6 months with pets.', pets: [6, 'mo'] },
      { k: 'filter', t: 'Replace the refrigerator water filter', area: 'Appliances', every: [6, 'mo'], who: 'DIY', min: 5, cost: [25, 60], how: 'Mark not needed if it has no water dispenser.' },
    ],
    dishwasher: [{ k: 'filter', t: 'Clean the dishwasher filter', area: 'Appliances', every: [1, 'mo'], who: 'DIY', min: 10, cost: [0, 0], how: 'Twist it out from the bottom and rinse.' }],
    range: [{ k: 'deep', t: 'Deep clean the oven and stovetop', area: 'Appliances', every: [6, 'mo'], who: 'DIY', min: 60, cost: [0, 10], how: 'For gas, check the flames burn blue and even.' }],
    hood: [{ k: 'filter', t: 'Degrease the range hood filter', area: 'Appliances', every: [3, 'mo'], who: 'DIY', min: 15, cost: [0, 0], how: 'Soak in hot water with dish soap and baking soda.' }],
    disposal: [{ k: 'clean', t: 'Clean and freshen the garbage disposal', area: 'Appliances', every: [1, 'mo'], who: 'DIY', min: 5, cost: [0, 0], how: 'Ice cubes and a little dish soap, then cold water.' }],
    garagedoor: [
      { k: 'lube', t: 'Lubricate the garage door and test auto-reverse', area: 'Outside', every: [3, 'mo'], who: 'DIY', min: 20, cost: [0, 10], how: 'Lay a board under the door; it should reverse when it touches.' },
      { k: 'service', t: 'Garage door spring and track service', area: 'Outside', every: [2, 'y'], who: 'Pro', min: 60, cost: [100, 200], how: 'Springs are dangerous to adjust yourself.' },
    ],
    generator: [
      { k: 'run', t: 'Run the generator under load', area: 'Outside', every: [1, 'mo'], who: 'DIY', min: 20, cost: [0, 0], how: 'Standby units usually run a weekly self-test; check it happened.' },
      { k: 'service', t: 'Generator service: oil, filter, plugs', late: 330, area: 'Outside', every: [1, 'y'], on: [[10, 1]], who: 'Pro', min: 90, cost: [150, 350], how: 'Before winter storms.' },
    ],
    other: [],
  };

  const CAR = [
    { k: 'oil', t: 'Oil and filter change', area: 'Car', every: [1, 'y'], mi: 7500, who: 'Shop', min: 45, cost: [60, 120], how: 'Follow the car\'s oil-life or Maintenance Minder when it has one.', when: (c) => c.fuel !== 'ev' },
    { k: 'rotate', t: 'Rotate tires', area: 'Car', every: [1, 'y'], mi: 7500, who: 'Shop', min: 45, cost: [0, 60], how: '', when: (c) => !c.tesla },
    { k: 'rotate', t: 'Rotate tires', area: 'Car', every: [1, 'y'], mi: 6250, who: 'Shop', min: 45, cost: [0, 60], how: 'Tesla: every 6,250 miles, or when tread differs by 2/32 inch.', when: (c) => c.tesla },
    { k: 'pressure', t: 'Check tire pressure and tread', area: 'Car', every: [1, 'mo'], who: 'DIY', min: 10, cost: [0, 0], how: 'Pressure drops in cold weather. The right numbers are on the driver door frame.' },
    { k: 'cabin', t: 'Replace the cabin air filter', area: 'Car', every: [1, 'y'], mi: 15000, who: 'DIY or shop', min: 20, cost: [20, 80], how: '', when: (c) => c.fuel !== 'ev' },
    { k: 'cabin', t: 'Replace the cabin air filter', area: 'Car', every: [2, 'y'], who: 'DIY or shop', min: 20, cost: [30, 100], how: 'Tesla: every 2 years for Model 3 and Y, 3 years for newer S and X.', when: (c) => c.fuel === 'ev' },
    { k: 'air', t: 'Replace the engine air filter', area: 'Car', every: [3, 'y'], mi: 30000, who: 'DIY or shop', min: 15, cost: [20, 60], how: '', when: (c) => c.fuel !== 'ev' },
    { k: 'brakefluid', t: 'Replace brake fluid', area: 'Car', every: [3, 'y'], who: 'Shop', min: 60, cost: [80, 150], how: '', when: (c) => c.fuel !== 'ev' },
    { k: 'brakefluid', t: 'Test brake fluid', area: 'Car', every: [4, 'y'], who: 'Shop', min: 30, cost: [0, 100], how: 'Tesla: test every 4 years, replace if needed.', when: (c) => c.fuel === 'ev' },
    { k: 'brakelube', t: 'Clean and lubricate brake calipers (salted roads)', area: 'Car', every: [1, 'y'], mi: 12500, on: [[4, 1]], who: 'Shop', min: 60, cost: [80, 200], how: 'Tesla recommends this yearly where roads are salted, since EV brakes get little use and can seize.', when: (c, x) => c.fuel === 'ev' && x.cold },
    { k: 'coolant', t: 'Replace engine coolant', area: 'Car', every: [10, 'y'], mi: 100000, who: 'Shop', min: 60, cost: [100, 200], how: 'Many newer cars go 100,000 miles first, then every 50,000.', when: (c) => c.fuel !== 'ev' },
    { k: 'plugs', t: 'Replace spark plugs', area: 'Car', every: [10, 'y'], mi: 100000, who: 'Shop', min: 90, cost: [150, 400], how: '', when: (c) => c.fuel !== 'ev' },
    { k: 'wipers', t: 'Replace wiper blades, top up washer fluid', late: 150, area: 'Car', every: [1, 'y'], on: [[10, 15]], who: 'DIY', min: 15, cost: [20, 60], how: 'Use winter washer fluid.' },
    { k: 'battery', t: 'Test the 12-volt battery before winter', late: 120, area: 'Car', every: [1, 'y'], on: [[10, 15]], who: 'Shop', min: 15, cost: [0, 0], how: 'Most parts stores test for free. Batteries last 3 to 5 years.', when: (c, x) => c.fuel !== 'ev' && x.cold },
    { k: 'snowtires-on', t: 'Put on winter tires', area: 'Car', every: [1, 'y'], on: [[11, 15]], who: 'Shop', min: 60, cost: [0, 120], how: '', when: (c) => c.winterTires },
    { k: 'snowtires-off', t: 'Take off winter tires', area: 'Car', every: [1, 'y'], on: [[4, 1]], who: 'Shop', min: 60, cost: [0, 120], how: '', when: (c) => c.winterTires },
    { k: 'inspect', t: 'State inspection', area: 'Car', every: [2, 'y'], who: 'Inspection station', min: 60, cost: [0, 0], how: 'New Jersey: every 2 years, can be done up to 2 months before the sticker date. Electric cars are exempt.', anchor: (c) => monthEnd(asDate(c.inspDue)), when: (c) => !!asDate(c.inspDue) },
    { k: 'register', t: 'Renew registration', area: 'Car', every: [1, 'y'], who: 'Online', min: 15, cost: [0, 0], how: 'The date is on your registration card.', anchor: (c) => monthEnd(asDate(c.regDue)), when: (c) => !!asDate(c.regDue) },
  ];

  // Rough climate guess from a US ZIP: freezing winters unless it is in a warm southern area.
  function coldFromZip(zip) {
    const z = parseInt(String(zip || '').slice(0, 3), 10);
    if (!Number.isFinite(z)) return true;
    const warm = [[320, 349], [700, 714], [750, 799], [850, 865], [889, 891], [900, 935], [967, 968], [369, 369], [395, 396], [303, 319]];
    return !warm.some(([a, b]) => z >= a && z <= b);
  }
  const climateCold = (p) => (p.winter === 'mild' ? false : p.winter === 'cold' ? true : coldFromZip(p.zip));

  function everyMonths(e) { const [n, u] = e; return u === 'y' ? n * 12 : u === 'w' ? n / 4.345 : n; }
  function stepDue(from, e) { const [n, u] = e; return u === 'y' ? addM(from, n * 12) : u === 'w' ? addD(from, n * 7) : addM(from, n); }

  // Car miles today: last reading plus the monthly average since then.
  function estMiles(car, today, usual) {
    const m = +car.miles || 0; if (!m) return 0;
    const at = isDate(car.milesAt) ? car.milesAt : today;
    const per = +car.perMonth || usual || 0;
    return Math.round(m + Math.max(0, days(at, today)) / 30.44 * per);
  }

  const USUAL = 1000; // miles a month when the owner has not said
  // A guess at the odometer on a day, before or after the last reading. Only used to space mileage tasks.
  function milesOn(car, date) {
    const m = +car.miles || 0; if (!m) return 0;
    return Math.max(0, Math.round(m + days(isDate(car.milesAt) ? car.milesAt : date, date) / 30.44 * (+car.perMonth || USUAL)));
  }

  // Next best-time date after "after" for a task with an "on" list. "minGap" days keeps two windows from landing together.
  function nextOn(on, after) {
    const y = pd(after).getFullYear(); const c = [];
    for (let yy = y - 1; yy <= y + 2; yy++) on.forEach(([m, d]) => c.push(yy + '-' + pad2(m) + '-' + pad2(d)));
    c.sort(); return c.find((x) => x > after) || c[c.length - 1];
  }

  // The latest season date on or before "today" for a task with an "on" list.
  function lastOn(on, today) {
    const y = pd(today).getFullYear(); const c = [];
    for (let yy = y - 1; yy <= y; yy++) on.forEach(([m, d]) => c.push(yy + '-' + pad2(m) + '-' + pad2(d)));
    return c.sort().filter((x) => x <= today).pop() || '';
  }
  // Skipping once: the date the task comes back.
  const skipDate = (t, today) => (t.on ? nextOn(t.on, t.due > today ? t.due : today) : stepDue(today, t.every));
  // "Don't know when": still worth doing now when its season only just passed. late = days after the season date (45 unless the task says more).
  const stillInSeason = (t, today) => !!t.on && days(lastOn(t.on, today), today) <= (t.late || 45);

  function lastLog(S, key) {
    let best = null;
    (S.log || []).forEach((l) => { if (Array.isArray(l.tasks) && l.tasks.includes(key) && isDate(l.date) && (!best || l.date > best.date)) best = l; });
    return best;
  }

  // The full plan. S: {profile, items, cars, log, tasks (owner changes by key), custom}
  function plan(S, today) {
    const p = S.profile || {};
    const ctx = { cold: climateCold(p), pets: p.pets === 'yes' };
    // The day this plan began. A seasonal task that comes due after it stays due until it is done or skipped.
    const since = isDate(p.since) && p.since < today ? p.since : today;
    const items = (S.items || []).filter((i) => !i.retired);
    ctx.hasFurnace = items.some((i) => i.cat === 'furnace' || i.cat === 'heatpump');
    const out = [];
    const add = (tpl, key, target, extra) => {
      const ch = (S.tasks || {})[key] || {};
      let every = tpl.every;
      if (ctx.pets && tpl.pets) every = tpl.pets;
      if (Array.isArray(ch.every) && ch.every[0] > 0) every = ch.every;
      const t = {
        key, tpl: tpl.k, title: ch.title || tpl.t, area: tpl.area, target: target.type, targetId: target.id || '', targetName: target.name || 'House',
        every, on: ch.every ? null : tpl.on || null, mi: ch.mi != null ? +ch.mi || 0 : tpl.mi || 0, who: tpl.who, min: tpl.min, cost: tpl.cost, how: tpl.how || '', late: tpl.late || 0,
        off: !!ch.off, custom: !!tpl.custom, once: !!tpl.once, note: ch.note || '',
      };
      const last = lastLog(S, key);
      const lastDone = [last && last.date, isDate(ch.lastDone) ? ch.lastDone : ''].filter(Boolean).sort().pop() || '';
      t.last = lastDone; t.lastMiles = last && (+last.miles || +last.milesEst) || +ch.lastMiles || 0;
      let due = '', why = '';
      const anchor = tpl.anchor ? tpl.anchor(extra || p) : '';
      if (lastDone) {
        // In season: the season nearest to a full round after the last time, so a job done every 2 or 3 years does not come back a year early.
        const mo = everyMonths(every);
        due = t.on ? nextOn(t.on, addD(lastDone, Math.round((mo >= 12 ? mo - 6 : mo * 0.5) * 30.44))) : stepDue(lastDone, every); why = 'last';
        // A date printed on a sticker or card wins over counting from the last visit. Done up to 4 months early counts for that date.
        if (anchor) { if (days(lastDone, anchor) > 120) { due = anchor; why = 'anchor'; } else if (lastDone <= anchor) due = monthEnd(stepDue(anchor, every)); }
      } else if (isDate(ch.firstDue)) { due = ch.firstDue; why = 'set'; }
      else if (anchor) { due = anchor; why = 'anchor'; }
      else if (tpl.since && tpl.since(p)) { due = stepDue(tpl.since(p), every); why = 'installed'; }
      else if (target.since && !t.on && stepDue(target.since, every) >= today) { due = stepDue(target.since, every); why = 'installed'; }
      else if (t.on) { due = nextOn(t.on, addD(since, -31)); why = 'season'; if (due < since) due = since; t.ask = !ch.asked && !t.off && stillInSeason(t, today); }
      else { due = today; why = 'new'; }
      // Miles: whichever comes first.
      if (t.mi && extra && extra.type === 'car') {
        const car = extra.car, now = estMiles(car, today, USUAL), per = +car.perMonth || USUAL;
        if (t.lastMiles) {
          t.dueMiles = t.lastMiles + t.mi; t.milesLeft = t.dueMiles - now;
          if (per > 0) { const mDue = addD(today, Math.round(t.milesLeft / per * 30.44)); if (mDue < due) { due = mDue; why = why === 'new' ? 'miles' : why + '+miles'; } }
        }
      }
      // A date or odometer reading set from a document (technician's advice), until the task is next done after it was set.
      if (isDate(ch.dueBy) && (!lastDone || !isDate(ch.dueFrom) || lastDone <= ch.dueFrom)) { due = ch.dueBy; why = 'advice'; }
      if (extra && extra.type === 'car' && (+ch.dueMiles > 0 || +tpl.atMiles > 0) && (!lastDone || !isDate(ch.dueFrom) || lastDone <= ch.dueFrom || +tpl.atMiles > 0)) {
        const car = extra.car, now = estMiles(car, today, USUAL), per = +car.perMonth || USUAL;
        t.dueMiles = +ch.dueMiles || +tpl.atMiles; t.milesLeft = t.dueMiles - now;
        const mDue = addD(today, Math.round(t.milesLeft / per * 30.44));
        if (why === 'new' || mDue < due) { due = mDue; why = why === 'new' ? 'miles' : why + '+miles'; }
      }
      // Skipped once: wait for the next round, unless it was done after the skip.
      if (isDate(ch.skipTo) && (!lastDone || !isDate(ch.skipAt) || lastDone < ch.skipAt)) { due = ch.skipTo; why = 'skip'; t.ask = false; delete t.dueMiles; delete t.milesLeft; }
      if (isDate(ch.snooze) && ch.snooze > due) { due = ch.snooze; t.snoozed = true; }
      t.due = due; t.why = why; t.isNew = why === 'new';
      const dd = days(today, due);
      t.status = t.off ? 'off' : t.isNew ? 'new' : dd < 0 ? 'overdue' : dd <= 30 ? 'soon' : 'later';
      t.daysLeft = dd;
      out.push(t);
    };
    HOUSE.forEach((tpl) => { if (!tpl.when || tpl.when(p, ctx)) add(tpl, tpl.k, { type: 'house', name: 'House' }); });
    items.forEach((it) => {
      (ITEM[it.cat] || []).forEach((tpl) => { if (!tpl.when || tpl.when(p, ctx)) add(tpl, tpl.k + ':' + it.id, { type: 'item', id: it.id, name: it.name || (CATS[it.cat] || {}).name || 'Item', since: asDate(it.installed) }); });
    });
    (S.cars || []).forEach((car) => {
      const c = Object.assign({}, car, { tesla: /tesla/i.test(car.make || '') });
      CAR.forEach((tpl) => { if (!tpl.when || tpl.when(c, ctx)) add(tpl, tpl.k + ':' + car.id, { type: 'car', id: car.id, name: car.name || [car.make, car.model].filter(Boolean).join(' ') || 'Car' }, Object.assign({ type: 'car', car: c }, c)); });
    });
    (S.custom || []).forEach((cu) => {
      const tg = cu.target && cu.target !== 'house' ? (items.find((i) => i.id === cu.target) ? { type: 'item', id: cu.target, name: items.find((i) => i.id === cu.target).name } : (S.cars || []).find((c) => c.id === cu.target) ? { type: 'car', id: cu.target, name: (S.cars.find((c) => c.id === cu.target).name) } : null) : { type: 'house', name: 'House' };
      if (!tg) return;
      // A one-off task (from a document) leaves the plan once it is logged done.
      if (cu.once && lastLog(S, 'c:' + cu.id)) return;
      const car = tg.type === 'car' ? S.cars.find((c) => c.id === cu.target) : null;
      add({ k: cu.id, t: cu.title, area: cu.area || 'Custom', every: Array.isArray(cu.every) ? cu.every : [1, 'y'], on: Array.isArray(cu.on) && cu.on.length ? cu.on : null, mi: +cu.mi || 0, who: cu.who || 'DIY', min: 0, cost: [0, 0], how: cu.how || '', custom: true, once: !!cu.once, atMiles: +cu.atMiles || 0 }, 'c:' + cu.id, tg, car ? { type: 'car', car } : null);
    });
    const rank = { overdue: 0, soon: 1, new: 2, later: 3, off: 4 };
    out.sort((a, b) => rank[a.status] - rank[b.status] || (a.due < b.due ? -1 : a.due > b.due ? 1 : a.title < b.title ? -1 : 1));
    return out;
  }

  // Item age and expected life, for the item card.
  function ageNote(it, today) {
    const d = asDate(it.installed); const c = CATS[it.cat]; if (!d) return '';
    const yrs = Math.max(0, days(d, today) / 365.25);
    const a = yrs < 1 ? 'Under a year old' : Math.floor(yrs) + (Math.floor(yrs) === 1 ? ' year old' : ' years old');
    if (!c || !c.life) return a;
    if (yrs >= c.life[1]) return a + '. Past the usual ' + c.life[0] + ' to ' + c.life[1] + ' years: start budgeting for a replacement.';
    if (yrs >= c.life[0]) return a + '. Nearing the usual ' + c.life[0] + ' to ' + c.life[1] + ' years.';
    return a + '. These usually last ' + c.life[0] + ' to ' + c.life[1] + ' years.';
  }

  const everyTxt = (e) => { const [n, u] = e; const w = { mo: 'month', y: 'year', w: 'week' }[u] || u; return n === 1 ? 'Every ' + w : 'Every ' + n + ' ' + w + 's'; };

  const api = { CATS, HOUSE, ITEM, CAR, plan, estMiles, milesOn, ageNote, everyTxt, coldFromZip, climateCold, nextOn, lastOn, skipDate, stillInSeason, stepDue, addM, addD, days, asDate, isDate };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.HCLib = api;
})(typeof self !== 'undefined' ? self : this);
