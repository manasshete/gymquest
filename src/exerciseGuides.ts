// Each entry corresponds to one pair of images in exercise-guide.webp, in row order.
const guides: [string[], string][] = [
  [['Incline press'], 'Lie on an incline bench with your feet planted. Lower the bar to your upper chest, then press it up over your shoulders.'],
  [['Chest-supported row'], 'Rest your chest on an incline bench and let the dumbbells hang. Pull your elbows back toward your hips, then lower the weights slowly.'],
  [['Lat pulldown'], 'Secure your thighs and grip the bar wider than your shoulders. Draw your elbows down until the bar reaches your upper chest, then slowly extend your arms.'],
  [['Reverse pec deck'], 'Face the chest pad with the handles at shoulder height. Keep a slight bend in your elbows and sweep your arms out to the sides. Return slowly.'],
  [['Overhead cable triceps extension', 'Tricep Extension'], 'Face away from the pulley with the rope behind your head. Keep your upper arms steady as you straighten your elbows, then bend them slowly.'],
  [['Smith machine squat'], 'Rest the bar across your upper back and brace your torso. Bend your hips and knees, keeping your knees in line with your toes. Push through your feet to stand.'],
  [['Seated hamstring curl', 'Leg Curl'], 'Align your knees with the machine pivot and secure your thighs. Pull your heels down and back against the roller, then slowly straighten your legs.'],
  [['Romanian deadlift'], 'Stand with the bar against your thighs and knees slightly bent. Push your hips back, keeping the bar close and your back neutral. Stand tall when you feel a stretch in your hamstrings.'],
  [['Standing calf raise', 'Calf Raise'], 'Place the balls of your feet on the platform with your heels free. Rise onto your toes, pause, then slowly lower your heels.'],
  [['Dead bug'], 'Lie on your back with knees above hips and arms up. Keep your lower back against the floor as you extend one leg and the opposite arm. Return and switch sides.'],
  [['Bench Press'], 'Plant your feet and draw your shoulder blades back. Lower the bar to your mid-chest, then press it up until your arms are straight.'],
  [['Shoulder Press'], 'Sit tall with dumbbells at shoulder height. Press them overhead without arching your back, then lower them to shoulder height.'],
  [['Seated Cable Row'], 'Sit tall with your feet braced and arms extended. Pull the handle toward your lower ribs, keeping your torso still. Slowly reach forward again.'],
  [['Bicep Curl'], 'Face a low pulley and grip the bar palms up. Keep your elbows by your sides as you curl the bar toward your shoulders, then lower it slowly.'],
  [['Tricep Pushdown'], 'Face a high pulley with elbows tucked beside your ribs. Push the bar down until your arms straighten. Let your elbows bend slowly to reset.'],
  [['Squat'], 'Rest the bar across your upper back and brace your torso. Bend your knees and hips while keeping your feet flat. Push through your feet to stand.'],
  [['Leg Press'], 'Keep your hips and back against the pad. Lower the platform until your knees bend comfortably, then press through your feet without locking your knees.'],
  [['Incline Dumbbell Press'], 'Lie on an incline bench with dumbbells beside your upper chest. Press them up over your shoulders, then lower them slowly.'],
  [['Chest Fly'], 'Lie flat with dumbbells above your chest. Keep your elbows slightly bent as you open your arms to the sides. Bring the weights back together above your chest.'],
  [['Overhead Press'], 'Sit upright with the bar at shoulder height. Brace your torso, press the bar overhead, then lower it to your upper chest.'],
  [['Lateral Raise'], 'Stand with dumbbells by your sides. Lead with slightly bent elbows to raise your arms to shoulder height, then lower slowly.'],
  [['Pull-up'], 'Hang from the bar with palms facing away. Pull your elbows down until your chin clears the bar, then lower yourself slowly.'],
  [['Dumbbell Row'], 'Support one hand and knee on a bench. With your back level, pull the dumbbell toward your hip, then lower it. Switch sides.'],
  [['Face Pull'], 'Hold the rope at face height with arms extended. Pull the ends toward your ears with elbows raised, then slowly extend your arms.'],
  [['Hammer Curl'], 'Hold dumbbells with palms facing each other. Keep your elbows at your sides as you curl the weights toward your shoulders, then lower slowly.'],
  [['Goblet Squat'], 'Hold a dumbbell close to your chest. Lower your hips between your knees with your heels planted, then push through your feet to stand.'],
  [['Push-up'], 'Start in a plank with hands just wider than your shoulders. Lower your chest by bending your elbows, then press back up while keeping your body straight.'],
  [['Glute Bridge'], 'Lie on your back with knees bent and feet flat. Push through your heels to lift your hips until your shoulders, hips and knees line up. Lower slowly.'],
  [['Bicycle Crunch'], 'Lie on your back with knees raised. Rotate one shoulder toward the opposite knee as you extend the other leg. Alternate sides without pulling on your neck.'],
  [['Reverse Crunch'], 'Lie on your back with knees bent above your hips. Curl your pelvis up to lift your hips slightly off the floor, then lower slowly.'],
  [['Seated cable fly'], 'Sit between the pulleys with arms open at chest height. Keep your elbows slightly bent as you bring the handles together in front of your chest. Slowly open your arms.'],
  [['Bayesian cable curl'], 'Face away from a low pulley with your upper arm slightly behind you. Keep that arm still as you curl the handle toward your shoulder. Lower slowly and switch sides.'],
  [['Cable triceps kickback'], 'Face a low pulley and hinge forward. Keep your upper arm beside your torso as you straighten your elbow behind you. Bend it slowly and switch sides.'],
  [['Cable lateral raise'], 'Stand sideways to a low pulley and hold the handle in your far hand. Raise that arm out to shoulder height with a slight elbow bend. Lower slowly and switch sides.'],
]

export function exerciseGuide(name: string) {
  const key = name.trim().toLowerCase().replace(/[-\s]+/g, ' ')
  const index = guides.findIndex(([names]) =>
    names.some((label) => label.toLowerCase().replaceAll('-', ' ') === key),
  )
  if (index !== -1) return { index, instructions: guides[index][1] }
}
