// Програма v2 за таблицею з плану — тестовий приклад відповіді Claude у форматі pidkhid.program.v1
const S = (slotId, exerciseId, sets, reps, rir, restSec, extra) => Object.assign({ slotId, exerciseId, sets, reps, rir, restSec, progression: 'double' }, extra || {});
const warm = (id) => ({ slotId: id, exerciseId: 'pullup_bw', role: 'warmup', sets: 2, reps: [3, 5], rir: [4, 5], restSec: 90, progression: 'none' });
const abs = (id, extra) => S(id, 'crunch', 3, [15, 20], [1, 3], 60, Object.assign({ role: 'abs' }, extra || {}));
const cardio = (id) => ({ slotId: id, exerciseId: 'treadmill_incline', role: 'cardio' });
function v2(basedOnVersion) {
  return {
    schema: 'pidkhid.program.v1', basedOnVersion, name: 'v2 — пріоритет рук',
    rationale: ['Жим гантелей сидячи 4 → 2 підходи: звільняємо час під трицепс', 'Віджимання від лави → бруси: менше навантаження на плече'],
    rotation: ['A', 'B', 'C'], weeklyTargets: { biceps: [14, 18], triceps: [14, 18] },
    days: [
      { id: 'A', name: 'Груди · плечі · трицепс', estMin: 85, slots: [warm('A0'),
        S('A1', 'bench_bb', 4, [6, 10], [2, 3], 150, { alternatives: ['bench_smith', 'incline_bb'], startKg: null }),
        S('A2', 'incline_db_press', 3, [8, 12], [1, 3], 90), S('A3', 'db_fly', 2, [12, 15], [1, 2], 75, { alternatives: ['cable_crossover'] }),
        S('A4', 'db_shoulder_press', 2, [8, 12], [1, 3], 90), S('A5', 'lateral_raise', 3, [12, 20], [0, 2], 60), S('A6', 'oh_cable_ext', 3, [10, 15], [0, 2], 75),
        S('A7a', 'pushdown_rope', 2, [10, 15], [0, 2], 0, { group: 'S1' }), S('A7b', 'hammer_db', 2, [10, 12], [0, 2], 90, { group: 'S1' }), abs('A8'), cardio('A9')] },
      { id: 'B', name: 'Спина · біцепс', estMin: 85, slots: [
        S('B1', 'pullup_weighted', 4, [6, 10], [1, 3], 120, { alternatives: ['lat_pulldown'] }), S('B2', 'row_bb', 3, [6, 10], [1, 3], 120), S('B3', 'row_cable_seated', 3, [10, 12], [1, 3], 90),
        S('B4a', 'rear_delt_machine', 2, [12, 20], [0, 2], 0, { group: 'S1' }), S('B4b', 'lateral_raise', 2, [12, 20], [0, 2], 60, { group: 'S1' }),
        S('B5', 'db_curl_seated', 3, [10, 12], [0, 2], 75), S('B6', 'preacher_curl', 2, [10, 15], [1, 2], 75), S('B7', 'dips', 3, [6, 12], [1, 3], 120, { alternatives: ['assisted_dip'] }), abs('B8'), cardio('B9')] },
      { id: 'C', name: 'Ноги · прес · руки', estMin: 85, slots: [warm('C0'),
        S('C1', 'squat_bb', 4, [6, 10], [2, 3], 180), S('C2', 'rdl_bb', 3, [8, 10], [2, 3], 150), S('C3', 'leg_press', 2, [10, 15], [1, 3], 120),
        S('C4', 'leg_curl_seated', 3, [10, 15], [0, 2], 75, { alternatives: ['leg_curl_lying'] }), S('C5', 'leg_extension', 2, [12, 15], [0, 2], 75),
        S('C6a', 'calf_raise_standing', 3, [10, 15], [0, 2], 0, { group: 'S1' }), abs('C6b', { group: 'S1' }),
        S('C7a', 'cable_curl', 4, [10, 15], [0, 2], 0, { group: 'S2' }), S('C7b', 'pushdown_bar', 3, [10, 15], [0, 2], 75, { group: 'S2' }), cardio('C8')] }
    ],
    newExercises: [{ id: 'assisted_dip', name: 'Віджимання в гравітроні', equipment: 'machine', muscles: { triceps: 1, chest: 0.5, front_delt: 0.5 }, increment: 5, loadType: 'total', implements: 1 }]
  };
}
const wrap = (obj) => 'Ось оновлена програма.\n\nКоротко: більше прямої роботи на руки {див. нижче}.\n\n```json\n' + JSON.stringify(obj, null, 2) + '\n```\n\nНапиши, як пройде перший тиждень.';
module.exports = { v2, wrap };
