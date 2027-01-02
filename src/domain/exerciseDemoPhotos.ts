/**
 * Local real-human demonstration photos sourced from the public-domain dataset
 * `free-exercise-db` (compressed WebP files stored under `public/exercises/`).
 *
 * Only exact movement + equipment matches are listed here. Unmatched exercises
 * intentionally return `null` so the viewer displays "no demonstration available".
 */
export interface ExerciseDemoEntry {
  datasetId: string;
  images: readonly string[];
  isStatic?: boolean;
  generatedIndices?: readonly number[];
}

export const EXERCISE_DEMO_PHOTOS: Record<string, ExerciseDemoEntry> = {
  bench_press: {
    datasetId: 'Barbell_Bench_Press_-_Medium_Grip',
    images: ['/exercises/bench_press/0.webp', '/exercises/bench_press/1.webp'],
  },
  incline_db_press: {
    datasetId: 'Incline_Dumbbell_Press',
    images: [
      '/exercises/incline_db_press/0.webp',
      '/exercises/incline_db_press/1.webp',
    ],
  },
  cable_chest_fly: {
    datasetId: 'Cable_Crossover',
    images: [
      '/exercises/cable_chest_fly/0.webp',
      '/exercises/cable_chest_fly/1.webp',
    ],
  },
  barbell_row: {
    datasetId: 'Bent_Over_Barbell_Row',
    images: ['/exercises/barbell_row/0.webp', '/exercises/barbell_row/1.webp'],
  },
  lat_pulldown: {
    datasetId: 'Wide-Grip_Lat_Pulldown',
    images: ['/exercises/lat_pulldown/0.webp', '/exercises/lat_pulldown/1.webp'],
  },
  seated_cable_row: {
    datasetId: 'Seated_Cable_Rows',
    images: [
      '/exercises/seated_cable_row/0.webp',
      '/exercises/seated_cable_row/1.webp',
    ],
  },
  back_squat: {
    datasetId: 'Barbell_Squat',
    images: ['/exercises/back_squat/0.webp', '/exercises/back_squat/1.webp'],
  },
  romanian_deadlift: {
    datasetId: 'Romanian_Deadlift',
    images: [
      '/exercises/romanian_deadlift/0.webp',
      '/exercises/romanian_deadlift/1.webp',
    ],
  },
  leg_press: {
    datasetId: 'Leg_Press',
    images: ['/exercises/leg_press/0.webp', '/exercises/leg_press/1.webp'],
  },
  overhead_press: {
    datasetId: 'Standing_Military_Press',
    images: [
      '/exercises/overhead_press/0.webp',
      '/exercises/overhead_press/1.webp',
    ],
  },
  lateral_raise: {
    datasetId: 'Side_Lateral_Raise',
    images: [
      '/exercises/lateral_raise/0.webp',
      '/exercises/lateral_raise/1.webp',
    ],
  },
  face_pull: {
    datasetId: 'Face_Pull',
    images: ['/exercises/face_pull/0.webp', '/exercises/face_pull/1.webp'],
  },
  barbell_curl: {
    datasetId: 'Barbell_Curl',
    images: ['/exercises/barbell_curl/0.webp', '/exercises/barbell_curl/1.webp'],
  },
  triceps_pushdown: {
    datasetId: 'Triceps_Pushdown',
    images: [
      '/exercises/triceps_pushdown/0.webp',
      '/exercises/triceps_pushdown/1.webp',
    ],
  },
  hanging_leg_raise: {
    datasetId: 'Hanging_Leg_Raise',
    images: [
      '/exercises/hanging_leg_raise/0.webp',
      '/exercises/hanging_leg_raise/1.webp',
    ],
  },
  home_pushups: {
    datasetId: 'Pushups',
    images: ['/exercises/home_pushups/0.webp', '/exercises/home_pushups/1.webp'],
  },
  home_incline_pushups: {
    datasetId: 'Decline_Push-Up',
    images: [
      '/exercises/home_incline_pushups/0.webp',
      '/exercises/home_incline_pushups/1.webp',
    ],
  },
  home_superman: {
    datasetId: 'Superman',
    images: [
      '/exercises/home_superman/0.webp',
      '/exercises/home_superman/1.webp',
    ],
  },
  home_air_squat: {
    datasetId: 'Bodyweight_Squat',
    images: [
      '/exercises/home_air_squat/0.webp',
      '/exercises/home_air_squat/1.webp',
    ],
  },
  home_glute_bridge: {
    datasetId: 'Butt_Lift_Bridge',
    images: [
      '/exercises/home_glute_bridge/0.webp',
      '/exercises/home_glute_bridge/1.webp',
    ],
  },
  home_diamond_pushup: {
    datasetId: 'Push-Ups_-_Close_Triceps_Position',
    images: [
      '/exercises/home_diamond_pushup/0.webp',
      '/exercises/home_diamond_pushup/1.webp',
    ],
  },
  home_plank: {
    datasetId: 'Plank',
    images: ['/exercises/home_plank/1.webp'],
    isStatic: true,
  },
  home_mountain_climbers: {
    datasetId: 'Mountain_Climbers',
    images: [
      '/exercises/home_mountain_climbers/0.webp',
      '/exercises/home_mountain_climbers/1.webp',
    ],
  },
  home_side_plank: {
    datasetId: 'Side_Bridge',
    images: [
      '/exercises/home_side_plank/0.webp',
      '/exercises/home_side_plank/1.webp',
    ],
  },
  home_bicycle_crunch: {
    datasetId: 'Air_Bike',
    images: [
      '/exercises/home_bicycle_crunch/0.webp',
      '/exercises/home_bicycle_crunch/1.webp',
    ],
  },
  home_tricep_dips_chair: {
    datasetId: 'Bench_Dips',
    images: [
      '/exercises/home_tricep_dips_chair/0.webp',
      '/exercises/home_tricep_dips_chair/1.webp',
    ],
  },
  rehab_dead_bug: {
    datasetId: 'Dead_Bug',
    images: [
      '/exercises/rehab_dead_bug/0.webp',
      '/exercises/rehab_dead_bug/1.webp',
    ],
  },
  flat_db_press: {
    datasetId: 'Dumbbell_Bench_Press',
    images: [
      '/exercises/flat_db_press/0.webp',
      '/exercises/flat_db_press/1.webp',
    ],
  },
  chest_dip: {
    datasetId: 'Dips_-_Chest_Version',
    images: ['/exercises/chest_dip/0.webp', '/exercises/chest_dip/1.webp'],
  },
  pec_deck_fly: {
    datasetId: 'Butterfly',
    images: ['/exercises/pec_deck_fly/0.webp', '/exercises/pec_deck_fly/1.webp'],
  },
  decline_barbell_press: {
    datasetId: 'Decline_Barbell_Bench_Press',
    images: [
      '/exercises/decline_barbell_press/0.webp',
      '/exercises/decline_barbell_press/1.webp',
    ],
  },
  pull_ups: {
    datasetId: 'Pullups',
    images: ['/exercises/pull_ups/0.webp', '/exercises/pull_ups/1.webp'],
  },
  single_arm_db_row: {
    datasetId: 'One-Arm_Dumbbell_Row',
    images: [
      '/exercises/single_arm_db_row/0.webp',
      '/exercises/single_arm_db_row/1.webp',
    ],
  },
  t_bar_row: {
    datasetId: 'Lying_T-Bar_Row',
    images: ['/exercises/t_bar_row/0.webp', '/exercises/t_bar_row/1.webp'],
  },
  straight_arm_pulldown: {
    datasetId: 'Straight-Arm_Pulldown',
    images: [
      '/exercises/straight_arm_pulldown/0.webp',
      '/exercises/straight_arm_pulldown/1.webp',
    ],
  },
  inverted_row: {
    datasetId: 'Inverted_Row',
    images: ['/exercises/inverted_row/0.webp', '/exercises/inverted_row/1.webp'],
  },
  bulgarian_split_squat: {
    datasetId: 'Split_Squat_with_Dumbbells',
    images: [
      '/exercises/bulgarian_split_squat/0.webp',
      '/exercises/bulgarian_split_squat/1.webp',
    ],
  },
  leg_extension: {
    datasetId: 'Leg_Extensions',
    images: [
      '/exercises/leg_extension/0.webp',
      '/exercises/leg_extension/1.webp',
    ],
  },
  lying_leg_curl: {
    datasetId: 'Lying_Leg_Curls',
    images: [
      '/exercises/lying_leg_curl/0.webp',
      '/exercises/lying_leg_curl/1.webp',
    ],
  },
  standing_calf_raise: {
    datasetId: 'Standing_Calf_Raises',
    images: [
      '/exercises/standing_calf_raise/0.webp',
      '/exercises/standing_calf_raise/1.webp',
    ],
  },
  seated_db_shoulder_press: {
    datasetId: 'Seated_Dumbbell_Press',
    images: [
      '/exercises/seated_db_shoulder_press/0.webp',
      '/exercises/seated_db_shoulder_press/1.webp',
    ],
  },
  arnold_press: {
    datasetId: 'Arnold_Dumbbell_Press',
    images: ['/exercises/arnold_press/0.webp', '/exercises/arnold_press/1.webp'],
  },
  cable_lateral_raise: {
    datasetId: 'Standing_Low-Pulley_Deltoid_Raise',
    images: [
      '/exercises/cable_lateral_raise/0.webp',
      '/exercises/cable_lateral_raise/1.webp',
    ],
  },
  reverse_pec_deck: {
    datasetId: 'Reverse_Machine_Flyes',
    images: [
      '/exercises/reverse_pec_deck/0.webp',
      '/exercises/reverse_pec_deck/1.webp',
    ],
  },
  incline_db_curl: {
    datasetId: 'Incline_Dumbbell_Curl',
    images: [
      '/exercises/incline_db_curl/0.webp',
      '/exercises/incline_db_curl/1.webp',
    ],
  },
  hammer_curl: {
    datasetId: 'Hammer_Curls',
    images: ['/exercises/hammer_curl/0.webp', '/exercises/hammer_curl/1.webp'],
  },
  overhead_cable_triceps_ext: {
    datasetId: 'Triceps_Overhead_Extension_with_Rope',
    images: [
      '/exercises/overhead_cable_triceps_ext/0.webp',
      '/exercises/overhead_cable_triceps_ext/1.webp',
    ],
  },
  skull_crusher: {
    datasetId: 'EZ-Bar_Skullcrusher',
    images: [
      '/exercises/skull_crusher/0.webp',
      '/exercises/skull_crusher/1.webp',
    ],
  },
  cable_crunch: {
    datasetId: 'Cable_Crunch',
    images: ['/exercises/cable_crunch/0.webp', '/exercises/cable_crunch/1.webp'],
  },
  russian_twist: {
    datasetId: 'Russian_Twist',
    images: [
      '/exercises/russian_twist/0.webp',
      '/exercises/russian_twist/1.webp',
    ],
  },
  ab_wheel_rollout: {
    datasetId: 'Ab_Roller',
    images: [
      '/exercises/ab_wheel_rollout/0.webp',
      '/exercises/ab_wheel_rollout/1.webp',
    ],
  },
  seated_forward_fold: {
    datasetId: 'generated:seated_forward_fold',
    images: ['/exercises/seated_forward_fold/0.webp'],
    isStatic: true,
  },
  home_prone_ytw: {
    datasetId: 'generated:prone_ytw',
    images: [
      '/exercises/home_prone_ytw/0.webp',
      '/exercises/home_prone_ytw/1.webp',
      '/exercises/home_prone_ytw/2.webp',
    ],
  },
  home_reverse_lunge: {
    datasetId: 'generated:reverse_lunge',
    images: [
      '/exercises/home_reverse_lunge/0.webp',
      '/exercises/home_reverse_lunge/1.webp',
    ],
  },
  home_pike_pushup: {
    datasetId: 'generated:pike_pushup',
    images: [
      '/exercises/home_pike_pushup/0.webp',
      '/exercises/home_pike_pushup/1.webp',
    ],
  },
  home_jumping_jacks: {
    datasetId: 'generated:jumping_jacks',
    images: [
      '/exercises/home_jumping_jacks/0.webp',
      '/exercises/home_jumping_jacks/1.webp',
    ],
  },
  home_burpees: {
    datasetId: 'generated:burpees',
    images: [
      '/exercises/home_burpees/0.webp',
      '/exercises/home_burpees/1.webp',
      '/exercises/home_burpees/2.webp',
      '/exercises/home_burpees/3.webp',
    ],
  },
  home_sumo_squat: {
    datasetId: 'generated:sumo_squat',
    images: [
      '/exercises/home_sumo_squat/0.webp',
      '/exercises/home_sumo_squat/1.webp',
    ],
  },
  rehab_bird_dog: {
    datasetId: 'generated:bird_dog',
    images: [
      '/exercises/rehab_bird_dog/0.webp',
      '/exercises/rehab_bird_dog/1.webp',
    ],
  },
  rehab_wall_sit: {
    datasetId: 'generated:wall_sit',
    images: ['/exercises/rehab_wall_sit/0.webp'],
    isStatic: true,
  },
  rehab_wall_pushup: {
    datasetId: 'generated:wall_pushup',
    images: [
      '/exercises/rehab_wall_pushup/0.webp',
      '/exercises/rehab_wall_pushup/1.webp',
    ],
  },
  rehab_wall_angel: {
    datasetId: 'generated:wall_angel',
    images: [
      '/exercises/rehab_wall_angel/0.webp',
      '/exercises/rehab_wall_angel/1.webp',
    ],
  },
  rehab_step_march: {
    datasetId: 'generated:step_march',
    images: [
      '/exercises/rehab_step_march/0.webp',
      '/exercises/rehab_step_march/1.webp',
    ],
  },
  home_wide_pushup: {
    datasetId: 'Push-Up_Wide',
    images: [
      '/exercises/home_wide_pushup/0.webp',
      '/exercises/home_wide_pushup/1.webp',
    ],
  },
  home_hands_elevated_pushup: {
    datasetId: 'Incline_Push-Up',
    images: [
      '/exercises/home_hands_elevated_pushup/0.webp',
      '/exercises/home_hands_elevated_pushup/1.webp',
    ],
  },
  home_pushup_to_side_plank: {
    datasetId: 'Push_Up_to_Side_Plank',
    images: [
      '/exercises/home_pushup_to_side_plank/0.webp',
      '/exercises/home_pushup_to_side_plank/1.webp',
      '/exercises/home_pushup_to_side_plank/2.webp',
    ],
    generatedIndices: [2],
  },
  home_cat_stretch: {
    datasetId: 'Cat_Stretch',
    images: [
      '/exercises/home_cat_stretch/0.webp',
      '/exercises/home_cat_stretch/1.webp',
    ],
  },
  home_childs_pose: {
    datasetId: 'Childs_Pose',
    images: [
      '/exercises/home_childs_pose/0.webp',
      '/exercises/home_childs_pose/1.webp',
    ],
  },
  home_dynamic_back_stretch: {
    datasetId: 'Dynamic_Back_Stretch',
    images: [
      '/exercises/home_dynamic_back_stretch/0.webp',
      '/exercises/home_dynamic_back_stretch/1.webp',
    ],
  },
  home_arm_circles: {
    datasetId: 'Arm_Circles',
    images: [
      '/exercises/home_arm_circles/0.webp',
      '/exercises/home_arm_circles/1.webp',
    ],
  },
  home_handstand_pushup: {
    datasetId: 'Handstand_Push-Ups',
    images: [
      '/exercises/home_handstand_pushup/0.webp',
      '/exercises/home_handstand_pushup/1.webp',
    ],
  },
  home_body_up: {
    datasetId: 'Body-Up',
    images: [
      '/exercises/home_body_up/0.webp',
      '/exercises/home_body_up/1.webp',
    ],
  },
  home_walking_lunge: {
    datasetId: 'Bodyweight_Walking_Lunge',
    images: [
      '/exercises/home_walking_lunge/0.webp',
      '/exercises/home_walking_lunge/1.webp',
    ],
  },
  home_single_leg_glute_bridge: {
    datasetId: 'Single_Leg_Glute_Bridge',
    images: [
      '/exercises/home_single_leg_glute_bridge/0.webp',
      '/exercises/home_single_leg_glute_bridge/1.webp',
    ],
  },
  home_glute_kickback: {
    datasetId: 'Glute_Kickback',
    images: [
      '/exercises/home_glute_kickback/0.webp',
      '/exercises/home_glute_kickback/1.webp',
    ],
  },
  home_side_leg_raise: {
    datasetId: 'Side_Leg_Raises',
    images: [
      '/exercises/home_side_leg_raise/0.webp',
      '/exercises/home_side_leg_raise/1.webp',
    ],
  },
  home_jump_squat: {
    datasetId: 'Freehand_Jump_Squat',
    images: [
      '/exercises/home_jump_squat/0.webp',
      '/exercises/home_jump_squat/1.webp',
    ],
  },
  home_split_squat_jump: {
    datasetId: 'Split_Squats',
    images: [
      '/exercises/home_split_squat_jump/0.webp',
      '/exercises/home_split_squat_jump/1.webp',
    ],
  },
  home_star_jump: {
    datasetId: 'Star_Jump',
    images: [
      '/exercises/home_star_jump/0.webp',
      '/exercises/home_star_jump/1.webp',
    ],
  },
  home_inchworm: {
    datasetId: 'Inchworm',
    images: [
      '/exercises/home_inchworm/0.webp',
      '/exercises/home_inchworm/1.webp',
    ],
  },
  home_crunches: {
    datasetId: 'Crunches',
    images: [
      '/exercises/home_crunches/0.webp',
      '/exercises/home_crunches/1.webp',
    ],
  },
  home_reverse_crunch: {
    datasetId: 'Reverse_Crunch',
    images: [
      '/exercises/home_reverse_crunch/0.webp',
      '/exercises/home_reverse_crunch/1.webp',
    ],
  },
  home_heel_touchers: {
    datasetId: 'Alternate_Heel_Touchers',
    images: [
      '/exercises/home_heel_touchers/0.webp',
      '/exercises/home_heel_touchers/1.webp',
    ],
  },
  home_cross_body_crunch: {
    datasetId: 'Cross-Body_Crunch',
    images: [
      '/exercises/home_cross_body_crunch/0.webp',
      '/exercises/home_cross_body_crunch/1.webp',
    ],
  },
  home_scissor_kick: {
    datasetId: 'Scissor_Kick',
    images: [
      '/exercises/home_scissor_kick/0.webp',
      '/exercises/home_scissor_kick/1.webp',
    ],
  },
  home_worlds_greatest_stretch: {
    datasetId: 'Worlds_Greatest_Stretch',
    images: [
      '/exercises/home_worlds_greatest_stretch/0.webp',
      '/exercises/home_worlds_greatest_stretch/1.webp',
    ],
  },
  home_calf_stretch_wall: {
    datasetId: 'Calf_Stretch_Hands_Against_Wall',
    images: [
      '/exercises/home_calf_stretch_wall/0.webp',
      '/exercises/home_calf_stretch_wall/1.webp',
    ],
  },
  home_hamstring_stretch: {
    datasetId: 'Seated_Floor_Hamstring_Stretch',
    images: [
      '/exercises/home_hamstring_stretch/0.webp',
      '/exercises/home_hamstring_stretch/1.webp',
    ],
  },
  incline_barbell_press: {
    datasetId: 'Barbell_Incline_Bench_Press_-_Medium_Grip',
    images: [
      '/exercises/incline_barbell_press/0.webp',
      '/exercises/incline_barbell_press/1.webp',
    ],
  },
  db_flat_fly: {
    datasetId: 'Dumbbell_Flyes',
    images: [
      '/exercises/db_flat_fly/0.webp',
      '/exercises/db_flat_fly/1.webp',
    ],
  },
  incline_db_fly: {
    datasetId: 'Incline_Dumbbell_Flyes',
    images: [
      '/exercises/incline_db_fly/0.webp',
      '/exercises/incline_db_fly/1.webp',
    ],
  },
  machine_chest_press: {
    datasetId: 'Machine_Bench_Press',
    images: [
      '/exercises/machine_chest_press/0.webp',
      '/exercises/machine_chest_press/1.webp',
    ],
  },
  low_cable_fly: {
    datasetId: 'Low_Cable_Crossover',
    images: [
      '/exercises/low_cable_fly/0.webp',
      '/exercises/low_cable_fly/1.webp',
    ],
  },
  barbell_deadlift: {
    datasetId: 'Barbell_Deadlift',
    images: [
      '/exercises/barbell_deadlift/0.webp',
      '/exercises/barbell_deadlift/1.webp',
    ],
  },
  close_grip_lat_pulldown: {
    datasetId: 'Close-Grip_Front_Lat_Pulldown',
    images: [
      '/exercises/close_grip_lat_pulldown/0.webp',
      '/exercises/close_grip_lat_pulldown/1.webp',
    ],
  },
  bent_over_db_row: {
    datasetId: 'Bent_Over_Two-Dumbbell_Row',
    images: [
      '/exercises/bent_over_db_row/0.webp',
      '/exercises/bent_over_db_row/1.webp',
    ],
  },
  leverage_iso_row: {
    datasetId: 'Leverage_Iso_Row',
    images: [
      '/exercises/leverage_iso_row/0.webp',
      '/exercises/leverage_iso_row/1.webp',
    ],
  },
  barbell_shrug: {
    datasetId: 'Barbell_Shrug',
    images: [
      '/exercises/barbell_shrug/0.webp',
      '/exercises/barbell_shrug/1.webp',
    ],
  },
  hyperextension_machine: {
    datasetId: 'Hyperextensions_Back_Extensions',
    images: [
      '/exercises/hyperextension_machine/0.webp',
      '/exercises/hyperextension_machine/1.webp',
    ],
  },
  hack_squat: {
    datasetId: 'Hack_Squat',
    images: [
      '/exercises/hack_squat/0.webp',
      '/exercises/hack_squat/1.webp',
    ],
  },
  barbell_front_squat: {
    datasetId: 'Front_Barbell_Squat',
    images: [
      '/exercises/barbell_front_squat/0.webp',
      '/exercises/barbell_front_squat/1.webp',
    ],
  },
  barbell_hip_thrust: {
    datasetId: 'Barbell_Hip_Thrust',
    images: [
      '/exercises/barbell_hip_thrust/0.webp',
      '/exercises/barbell_hip_thrust/1.webp',
    ],
  },
  dumbbell_lunges: {
    datasetId: 'Dumbbell_Lunges',
    images: [
      '/exercises/dumbbell_lunges/0.webp',
      '/exercises/dumbbell_lunges/1.webp',
    ],
  },
  seated_leg_curl: {
    datasetId: 'Seated_Leg_Curl',
    images: [
      '/exercises/seated_leg_curl/0.webp',
      '/exercises/seated_leg_curl/1.webp',
    ],
  },
  seated_calf_raise: {
    datasetId: 'Seated_Calf_Raise',
    images: [
      '/exercises/seated_calf_raise/0.webp',
      '/exercises/seated_calf_raise/1.webp',
    ],
  },
  hip_abductor_machine: {
    datasetId: 'Thigh_Abductor',
    images: [
      '/exercises/hip_abductor_machine/0.webp',
      '/exercises/hip_abductor_machine/1.webp',
    ],
  },
  hip_adductor_machine: {
    datasetId: 'Thigh_Adductor',
    images: [
      '/exercises/hip_adductor_machine/0.webp',
      '/exercises/hip_adductor_machine/1.webp',
    ],
  },
  front_db_raise: {
    datasetId: 'Front_Dumbbell_Raise',
    images: [
      '/exercises/front_db_raise/0.webp',
      '/exercises/front_db_raise/1.webp',
    ],
  },
  upright_barbell_row: {
    datasetId: 'Upright_Barbell_Row',
    images: [
      '/exercises/upright_barbell_row/0.webp',
      '/exercises/upright_barbell_row/1.webp',
    ],
  },
  seated_rear_delt_raise: {
    datasetId: 'Seated_Bent-Over_Rear_Delt_Raise',
    images: [
      '/exercises/seated_rear_delt_raise/0.webp',
      '/exercises/seated_rear_delt_raise/1.webp',
    ],
  },
  machine_shoulder_press: {
    datasetId: 'Machine_Shoulder_Military_Press',
    images: [
      '/exercises/machine_shoulder_press/0.webp',
      '/exercises/machine_shoulder_press/1.webp',
    ],
  },
  ez_bar_curl: {
    datasetId: 'EZ-Bar_Curl',
    images: [
      '/exercises/ez_bar_curl/0.webp',
      '/exercises/ez_bar_curl/1.webp',
    ],
  },
  preacher_curl: {
    datasetId: 'Preacher_Curl',
    images: [
      '/exercises/preacher_curl/0.webp',
      '/exercises/preacher_curl/1.webp',
    ],
  },
  concentration_curl: {
    datasetId: 'Concentration_Curls',
    images: [
      '/exercises/concentration_curl/0.webp',
      '/exercises/concentration_curl/1.webp',
    ],
  },
  cable_biceps_curl: {
    datasetId: 'Standing_Biceps_Cable_Curl',
    images: [
      '/exercises/cable_biceps_curl/0.webp',
      '/exercises/cable_biceps_curl/1.webp',
    ],
  },
  close_grip_bench_press: {
    datasetId: 'Close-Grip_Barbell_Bench_Press',
    images: [
      '/exercises/close_grip_bench_press/0.webp',
      '/exercises/close_grip_bench_press/1.webp',
    ],
  },
  rope_triceps_pushdown: {
    datasetId: 'Triceps_Pushdown_-_Rope_Attachment',
    images: [
      '/exercises/rope_triceps_pushdown/0.webp',
      '/exercises/rope_triceps_pushdown/1.webp',
    ],
  },
  standing_db_triceps_ext: {
    datasetId: 'Standing_Dumbbell_Triceps_Extension',
    images: [
      '/exercises/standing_db_triceps_ext/0.webp',
      '/exercises/standing_db_triceps_ext/1.webp',
    ],
  },
  barbell_wrist_curl: {
    datasetId: 'Palms-Up_Barbell_Wrist_Curl_Over_A_Bench',
    images: [
      '/exercises/barbell_wrist_curl/0.webp',
      '/exercises/barbell_wrist_curl/1.webp',
    ],
  },
  ab_crunch_machine: {
    datasetId: 'Ab_Crunch_Machine',
    images: [
      '/exercises/ab_crunch_machine/0.webp',
      '/exercises/ab_crunch_machine/1.webp',
    ],
  },
  cable_wood_chop: {
    datasetId: 'Standing_Cable_Wood_Chop',
    images: [
      '/exercises/cable_wood_chop/0.webp',
      '/exercises/cable_wood_chop/1.webp',
    ],
  },
  db_side_bend: {
    datasetId: 'Dumbbell_Side_Bend',
    images: [
      '/exercises/db_side_bend/0.webp',
      '/exercises/db_side_bend/1.webp',
    ],
  },
};

export function getExerciseDemoEntry(
  exerciseId: string
): ExerciseDemoEntry | null {
  return EXERCISE_DEMO_PHOTOS[exerciseId] ?? null;
}

export function getExerciseDemoPhotos(
  exerciseId: string
): readonly string[] | null {
  return EXERCISE_DEMO_PHOTOS[exerciseId]?.images ?? null;
}
