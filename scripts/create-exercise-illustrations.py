"""Original silent instructional silhouettes for movements without licensed footage.
Run from the repository root with Pillow and ffmpeg. These are pose/tempo
illustrations, not filmed coaching or a demonstration of safe entry/exit."""
from PIL import Image,ImageDraw,ImageFont
from pathlib import Path
from math import cos,pi
import subprocess,json
S=2
W,H=360,252
out=Path('src/media');out.mkdir(parents=True,exist_ok=True)

# Joint order: head, shoulder, hip, elbow, hand, knee, ankle.
# Side-view schematic. Support points stay fixed between key poses.
def P(h,s,p,e,w,k,a,far=None):
    other=far or ((e[0]+5,e[1]+3),(w[0]+5,w[1]+2),(k[0]+5,k[1]+3),(a[0]+5,a[1]+2))
    return (h,s,p,e,w,k,a,*other)
hang=P((177,77),(177,95),(178,150),(177,62),(177,31),(180,190),(180,220))
active=P((177,70),(177,87),(178,141),(177,58),(177,31),(180,181),(180,211))
top=P((176,20),(175,43),(176,99),(199,76),(177,31),(180,138),(180,168))
high=P((174,9),(172,29),(176,84),(202,54),(177,31),(180,124),(180,154))
muscle_top=P((175,-61),(173,-43),(177,27),(174,-5),(177,31),(179,66),(179,106))
muscle_high=P((175,-19),(173,1),(177,63),(199,39),(177,31),(179,103),(179,143))
def muscle_pose(pose):return tuple((x, y*.72+64.68) for x,y in pose)
bar_support=P((183,48),(180,70),(182,117),(180,97),(177,118),(183,157),(183,194))
bar_dip=P((202,66),(197,86),(179,137),(209,119),(177,118),(182,177),(183,214))
low_hang=P((168,105),(169,126),(166,179),(173,146),(157,100),(210,187),(234,220))
low_top=P((170,57),(171,79),(176,132),(192,112),(157,100),(216,172),(234,220))
low_support=P((170,28),(165,49),(173,101),(165,76),(157,100),(216,165),(234,220))
foot_hang=P((178,79),(178,100),(178,151),(178,65),(178,31),(205,183),(229,217))
foot_top=P((176,22),(175,43),(176,99),(199,76),(178,31),(207,162),(229,217))
dip_support=P((178,47),(178,69),(178,122),(178,98),(178,126),(188,167),(188,195))
dip_lower=P((173,73),(175,95),(175,151),(201,128),(178,126),(189,190),(189,216))
dip_foot_a=P((178,47),(178,69),(178,122),(178,98),(178,126),(205,171),(232,220))
dip_foot_b=P((173,73),(175,95),(175,151),(201,128),(178,126),(208,186),(232,220))
incline_a=P((106,100),(124,117),(184,146),(118,144),(115,166),(246,176),(291,198))
incline_b=P((86,137),(106,149),(170,166),(140,169),(115,166),(235,183),(291,198))
wrist_a=P((126,119),(145,137),(205,151),(145,172),(145,220),(207,220),(245,220))
wrist_b=P((106,116),(126,134),(184,150),(135,174),(145,220),(207,220),(245,220))
pike=P((115,171),(131,151),(174,92),(122,187),(115,220),(220,154),(250,220))
wall_pike=P((103,153),(115,128),(129,79),(113,174),(110,220),(200,102),(270,120))
wall_hand=P((115,177),(115,153),(117,99),(112,184),(112,220),(122,57),(125,22))
free_hand=P((173,177),(173,153),(174,99),(173,184),(173,220),(174,57),(173,17))
seat_a=P((102,108),(107,129),(120,214),(116,170),(120,220),(180,212),(236,220))
seat_b=P((102,108),(107,129),(120,214),(116,170),(120,220),(178,190),(233,191))
seat_tuck=P((102,108),(107,129),(120,214),(116,170),(120,220),(166,164),(195,183))
tuck=P((120,67),(124,88),(135,143),(125,125),(125,169),(176,113),(191,150))
one_leg=P((120,67),(124,88),(135,143),(125,125),(125,169),(191,143),(239,144))
lsit=P((120,67),(124,88),(135,143),(125,125),(125,169),(191,143),(246,143))
hollow=P((86,171),(103,185),(166,215),(73,156),(44,148),(205,178),(250,177))
crunch_a=P((88,205),(108,215),(163,215),(127,215),(150,215),(163,163),(214,165))
crunch_b=P((88,205),(108,215),(154,192),(127,215),(150,215),(134,146),(176,143))
knee_up=P((177,77),(177,95),(177,151),(177,62),(177,31),(220,132),(237,162))
leg_up=P((177,77),(177,95),(177,150),(177,62),(177,31),(223,149),(270,149))
squat_a=P((170,52),(170,76),(174,141),(191,114),(211,118),(177,180),(177,220))
squat_b=P((156,93),(149,114),(126,174),(181,120),(213,124),(177,176),(177,220))
plank=P((95,160),(115,169),(178,185),(122,195),(125,220),(245,199),(280,220))
side_plank=P((104,144),(125,164),(203,191),(125,199),(125,220),(246,206),(281,220))
# Original side-view cable exercise positions. The pulley stays fixed.
overhead_a=P((154,64),(158,85),(172,145),(138,54),(171,39),(180,185),(190,220))
overhead_b=P((154,64),(158,85),(172,145),(138,54),(103,22),(180,185),(190,220))
bayesian_a=P((170,54),(170,76),(171,141),(190,121),(199,164),(171,180),(171,220))
bayesian_b=P((170,54),(170,76),(171,141),(190,121),(166,88),(171,180),(171,220))
kick_a=P((120,92),(140,104),(202,142),(187,125),(186,164),(205,181),(205,220))
kick_b=P((120,92),(140,104),(202,142),(187,125),(233,144),(205,181),(205,220))
lateral_a=P((175,53),(175,76),(175,141),(196,117),(199,158),(175,180),(175,220))
lateral_b=P((175,53),(175,76),(175,141),(218,80),(249,81),(175,180),(175,220))
fly_a=P((175,63),(175,85),(175,148),(223,87),(264,91),(175,183),(175,220))
fly_b=P((175,63),(175,85),(175,148),(203,105),(176,112),(175,183),(175,220))

# Additional bodyweight, free-weight and band/suspension exercises. These
# show simplified positions and movement direction with matching equipment.
floorpress_a=P((72,204),(94,209),(156,213),(112,192),(112,163),(207,170),(238,220))
floorpress_b=P((72,204),(94,209),(156,213),(95,175),(95,139),(207,170),(238,220))
press_a=P((172,54),(171,76),(171,141),(154,109),(164,92),(171,180),(171,220))
press_b=P((172,54),(171,76),(171,141),(171,44),(171,16),(171,180),(171,220))
bandpress_a=P((173,53),(172,76),(172,142),(188,111),(158,108),(172,180),(172,220))
bandpress_b=P((173,53),(172,76),(172,142),(141,78),(109,78),(172,180),(172,220))
susp_press_a=P((145,74),(155,98),(190,151),(112,118),(104,140),(225,185),(250,220))
susp_press_b=P((126,102),(143,122),(180,164),(161,148),(104,140),(220,190),(250,220))
pike_low=P((107,194),(125,177),(174,94),(152,196),(115,220),(220,155),(250,220))
susp_y_a=P((184,69),(176,92),(153,147),(146,113),(118,124),(129,183),(110,220))
susp_y_b=P((173,57),(169,80),(150,139),(142,47),(121,15),(129,180),(110,220))
row_a=P((119,96),(140,109),(202,147),(141,150),(143,184),(205,186),(205,220))
row_b=P((119,96),(140,109),(202,147),(177,118),(172,148),(205,186),(205,220))
bandrow_a=P((174,54),(174,76),(174,141),(139,106),(104,107),(174,180),(174,220))
bandrow_b=P((174,54),(174,76),(174,141),(197,112),(170,105),(174,180),(174,220))
seatrow_a=P((118,98),(120,121),(127,185),(155,144),(191,145),(188,179),(244,200))
seatrow_b=P((118,98),(120,121),(127,185),(144,155),(122,143),(188,179),(244,200))
pullapart_a=P((175,55),(175,77),(175,142),(194,93),(177,110),(175,182),(175,220),far=((155,93),(173,110),(180,182),(180,220)))
pullapart_b=P((175,55),(175,77),(175,142),(217,80),(251,78),(175,182),(175,220),far=((133,80),(99,78),(180,182),(180,220)))
prone_a=P((77,198),(103,210),(170,213),(126,198),(110,187),(220,213),(268,218))
prone_b=P((77,190),(103,207),(170,213),(112,183),(89,170),(220,213),(268,218))
susp_row_a=P((206,93),(194,115),(155,159),(147,121),(115,127),(128,189),(107,220))
susp_row_b=P((190,61),(176,83),(147,141),(198,109),(156,98),(124,183),(107,220))
bandcurl_a=P((173,54),(173,76),(173,141),(173,119),(171,166),(173,180),(173,220))
bandcurl_b=P((173,54),(173,76),(173,141),(173,119),(155,85),(173,180),(173,220))
push_a=P((95,108),(115,129),(173,161),(115,175),(115,220),(232,192),(280,220))
push_b=P((80,173),(101,182),(168,194),(136,192),(115,220),(229,204),(280,220))
squat_band_a=P((170,52),(170,76),(174,141),(182,109),(164,77),(177,180),(177,220))
squat_band_b=P((156,93),(149,114),(126,174),(168,144),(150,115),(177,176),(177,220))
squat_susp_a=P((169,52),(169,76),(174,141),(145,108),(113,116),(177,180),(177,220))
squat_susp_b=P((157,93),(149,114),(126,174),(130,132),(112,118),(177,176),(177,220))
lunge_a=P((173,51),(173,74),(173,137),(183,115),(182,158),(188,178),(197,220),far=((165,114),(165,157),(156,177),(148,220)))
lunge_b=P((169,88),(169,110),(169,167),(179,146),(178,187),(210,177),(219,220),far=((161,146),(160,187),(137,206),(111,220)))
split_a=P((173,51),(173,74),(173,137),(183,115),(182,158),(197,177),(219,220),far=((165,115),(165,158),(141,179),(111,220)))
split_b=lunge_b
step_a=P((146,60),(146,82),(146,145),(157,122),(161,165),(181,168),(205,174),far=((139,122),(139,164),(142,178),(135,220)))
step_b=P((201,12),(202,34),(201,97),(212,73),(210,115),(204,134),(205,174),far=((194,73),(195,112),(187,132),(167,171)))
hinge_a=P((173,54),(173,76),(173,140),(189,112),(172,79),(173,181),(173,220))
hinge_b=P((116,106),(136,116),(190,143),(163,142),(142,120),(180,180),(173,220))
bicycle_a=P((85,164),(108,182),(166,215),(134,162),(112,152),(178,161),(224,170),far=((80,154),(99,148),(222,204),(276,206)))
bicycle_b=P((92,163),(111,183),(166,215),(91,151),(108,147),(222,204),(276,206),far=((139,160),(118,154),(178,161),(224,170)))
bird_a=P((117,134),(139,145),(203,145),(139,183),(139,220),(202,220),(247,220))
bird_b=P((117,134),(139,145),(203,145),(107,145),(67,145),(244,145),(287,145),far=((144,184),(144,220),(203,220),(247,220)))
march_a=P((173,48),(173,72),(173,137),(195,106),(190,137),(173,178),(173,220),far=((151,113),(157,150),(217,142),(221,181)))
march_b=P((173,48),(173,72),(173,137),(151,113),(157,150),(217,142),(221,181),far=((195,106),(190,137),(173,178),(173,220)))
climber_a=P((95,108),(115,129),(173,161),(115,175),(115,220),(132,190),(151,218),far=((120,175),(120,220),(232,192),(280,220)))
climber_b=P((95,108),(115,129),(173,161),(115,175),(115,220),(232,192),(280,220),far=((120,175),(120,220),(132,190),(151,218)))
jack_a=P((175,49),(175,73),(175,137),(192,115),(196,152),(175,178),(175,220),far=((158,115),(154,152),(181,178),(181,220)))
jack_b=P((175,49),(175,73),(175,137),(211,53),(220,12),(194,179),(220,220),far=((139,53),(130,12),(156,179),(130,220)))
walk_a=P((172,49),(172,73),(172,137),(192,112),(178,135),(193,178),(217,220),far=((152,112),(166,135),(154,178),(128,220)))
walk_b=P((172,49),(172,73),(172,137),(152,112),(166,135),(154,178),(128,220),far=((192,112),(178,135),(193,178),(217,220)))
bike_a=P((154,56),(159,79),(132,137),(192,102),(219,105),(175,148),(179,202),far=((195,104),(222,105),(158,167),(156,179)))
bike_b=P((154,56),(159,79),(132,137),(192,102),(219,105),(158,167),(156,179),far=((195,104),(222,105),(175,148),(179,202)))
swing_a=P((126,97),(144,112),(187,148),(172,155),(211,180),(181,182),(177,220))
swing_b=P((173,49),(173,72),(173,137),(137,91),(102,94),(173,181),(177,220))
burpee_c=P((153,112),(153,130),(153,184),(138,175),(124,220),(196,175),(206,220))

# stage labels accurately describe the depicted positions, not a workout prescription.
items=[
('active-hang',['Active hang'],[hang,active],['Relaxed start','Active hold'],'bar','hold'),
('scapular-pull-up',['Scapular pull-up'],[hang,active,hang],['Arms straight','Shoulders down','Return slowly'],'bar','rep'),
('high-pull-up',['High pull-up'],[hang,high,hang],['Still hang','Chest toward bar','Controlled lower'],'bar','rep'),
('straight-bar-support',['Straight-bar support'],[bar_support],['Supported hold'],'lowbar','hold'),
('straight-bar-dip',['Straight-bar dip'],[bar_support,bar_dip,bar_support],['Support','Short controlled range','Press to support'],'lowbar','rep'),
('low-bar-transition',['Low-bar transition'],[low_hang,low_top,low_support],['Feet grounded','Pull close','Supported turnover'],'transition','rep'),
('strict-muscle-up',['Strict bar muscle-up'],[muscle_pose(hang),muscle_pose(muscle_high),muscle_pose(muscle_top)],['Still hang','High pull','Support above bar'],'muscle','rep'),
('foot-assisted-pull-up',['Foot-assisted pull-up'],[foot_hang,foot_top,foot_hang],['Feet supported','Use gentle leg help','Lower under control'],'footbar','rep'),
('band-assisted-pull-up',['Band-assisted pull-up'],[hang,top,hang],['Band supports feet','Controlled pull','Controlled return'],'band','rep'),
('eccentric-pull-up',['Eccentric pull-up'],[top,hang],['Use a step to start high','Lower slowly'],'bar','rep'),
('paused-pull-up',['Paused pull-up'],[hang,top,top,hang],['Still hang','Pause above bar','Hold briefly','Lower slowly'],'bar','rep'),
('weighted-pull-up',['Weighted pull-up'],[hang,top,hang],['Secure belt','Controlled pull','Controlled lower'],'weighted','rep'),
('incline-push-up',['Incline push-up'],[incline_a,incline_b,incline_a],['Body straight','Chest toward support','Press away'],'incline','rep'),
('parallel-support',['Parallel-bar support'],[dip_support],['Straight arms; feet ready'],'parallel','hold'),
('foot-assisted-dip',['Foot-assisted dip'],[dip_foot_a,dip_foot_b,dip_foot_a],['Feet supported','Comfortable range','Press with leg help'],'parallel','rep'),
('strict-dip',['Strict dip'],[dip_support,dip_lower,dip_support],['Support','Controlled descent','Press up'],'parallel','rep'),
('wrist-rocks',['Wrist rocks'],[wrist_a,wrist_b,wrist_a],['Hands and knees','Gentle forward shift','Return slowly'],'floor','rep'),
('pike-support',['Pike support'],[pike],['Hips high; arms straight'],'floor','hold'),
('wall-assisted-pike',['Wall-assisted pike'],[wall_pike],['Spotter; feet low on wall'],'wallright','hold'),
('wall-handstand',['Wall handstand'],[wall_hand],['Coached wall hold'],'wallleft','hold'),
('independent-balance',['Independent balance'],[free_hand],['Coached freestanding hold'],'floor','hold'),
('seated-compression',['Seated compression'],[seat_a,seat_b,seat_a],['Sit tall','Lift heels briefly','Lower'],'floor','rep'),
('seated-tuck-hold',['Seated tuck hold'],[seat_tuck],['Seat stays down; feet lifted'],'floor','hold'),
('supported-tuck',['Supported tuck'],[tuck],['Lift hips; knees tucked'],'lbar','hold'),
('one-leg-l-sit',['One-leg L-sit'],[tuck,one_leg,one_leg],['Supported tuck','Extend one leg','Keep hips lifted'],'lbar','hold'),
('l-sit',['L-sit'],[lsit],['Straight arms and legs'],'lbar','hold'),
('hollow-body-hold',['Hollow-body hold'],[hollow],['Low back stays down'],'floor','hold'),
('reverse-crunch',['Reverse Crunch'],[crunch_a,crunch_b,crunch_a],['Knees bent','Small pelvic curl','Lower gently'],'floor','rep'),
('hanging-knee-raise',['Hanging knee raise'],[hang,knee_up,hang],['Still hang','Lift knees','Lower without swing'],'bar','rep'),
('hanging-leg-raise',['Hanging leg raise'],[hang,leg_up,hang],['Still hang','Raise legs under control','Lower slowly'],'bar','rep'),
('bodyweight-squat',['Bodyweight squat'],[squat_a,squat_b,squat_a],['Feet planted','Hips and knees bend','Stand tall'],'floor','rep'),
('plank',['Plank'],[plank],['Hold a straight body line'],'floor','hold'),
('side-plank',['Side plank'],[side_plank],['Keep hips lifted'],'floor','hold'),
('overhead-cable-extension',['Overhead cable triceps extension','Tricep Extension'],[overhead_a,overhead_b,overhead_a],['Elbows steady','Straighten elbows','Return slowly'],'overheadcable','rep'),
('bayesian-cable-curl',['Bayesian cable curl'],[bayesian_a,bayesian_b,bayesian_a],['Cable behind; elbow steady','Curl handle upward','Lower slowly'],'bayesiancable','rep'),
('cable-kickback',['Cable triceps kickback'],[kick_a,kick_b,kick_a],['Hinge; elbow steady','Straighten elbow','Return slowly'],'kickcable','rep'),
('cable-lateral-raise',['Cable lateral raise'],[lateral_a,lateral_b,lateral_a],['Hand across body','Raise to shoulder height','Lower slowly'],'lateralcable','rep'),
('seated-cable-fly',['Seated cable fly'],[fly_a,fly_b,fly_a],['Arms open','Bring handles together','Open slowly'],'flycable','rep'),
('dumbbell-floor-press',['Dumbbell floor press'],[floorpress_a,floorpress_b,floorpress_a],['Upper arms touch floor','Press above chest','Lower slowly'],'dumbbell','rep'),
('band-chest-press',['Band chest press'],[bandpress_a,bandpress_b,bandpress_a],['Band behind chest','Press forward','Return slowly'],'bandchest','rep'),
('suspension-chest-press',['Suspension chest press'],[susp_press_a,susp_press_b,susp_press_a],['Brace body','Bend elbows','Press away'],'suspension','rep'),
('standing-dumbbell-press',['Standing dumbbell press'],[press_a,press_b,press_a],['At shoulders','Press overhead','Lower slowly'],'dumbbell','rep'),
('pike-push-up',['Pike push-up'],[pike,pike_low,pike],['Hips high','Lower head between hands','Press up'],'floor','rep'),
('band-overhead-press',['Band overhead press'],[press_a,press_b,press_a],['Band under feet','Press overhead','Return slowly'],'bandfeet','rep'),
('suspension-y-raise',['Suspension Y raise'],[susp_y_a,susp_y_b,susp_y_a],['Face anchor','Raise arms into Y','Lower slowly'],'suspension','rep'),
('unsupported-dumbbell-row',['Unsupported dumbbell row'],[row_a,row_b,row_a],['Brace; hinge hips','Pull elbow back','Lower weight'],'dumbbell','rep'),
('band-row',['Band row'],[bandrow_a,bandrow_b,bandrow_a],['Arms forward','Row toward ribs','Extend slowly'],'bandfront','rep'),
('seated-band-row',['Seated band row'],[seatrow_a,seatrow_b,seatrow_a],['Sit tall','Pull toward ribs','Extend slowly'],'bandseat','rep'),
('band-pull-apart',['Band pull-apart'],[pullapart_a,pullapart_b,pullapart_a],['Band in front','Spread hands apart','Return slowly'],'bandhands','rep'),
('prone-w-raise',['Prone W raise'],[prone_a,prone_b,prone_a],['Lie prone; elbows bent','Gently lift arms','Lower slowly'],'floor','rep'),
('suspension-row',['Suspension row'],[susp_row_a,susp_row_b,susp_row_a],['Straight body','Pull toward handles','Lower slowly'],'suspension','rep'),
('band-curl',['Band curl'],[bandcurl_a,bandcurl_b,bandcurl_a],['Elbows by sides','Curl upward','Return slowly'],'bandfeet','rep'),
('close-grip-push-up',['Close-grip push-up'],[push_a,push_b,push_a],['Hands close; brace body','Elbows angled back','Press up'],'floor','rep'),
('chair-squat',['Chair squat'],[squat_a,squat_b,squat_a],['Stand in front of chair','Touch seat gently','Stand tall'],'chair','rep'),
('band-squat',['Band squat'],[squat_band_a,squat_band_b,squat_band_a],['Band under feet','Lower hips','Stand tall'],'bandfeet','rep'),
('suspension-assisted-squat',['Suspension-assisted squat'],[squat_susp_a,squat_susp_b,squat_susp_a],['Hold stable straps','Sit hips down','Stand tall'],'suspension','rep'),
('reverse-lunge',['Reverse lunge'],[lunge_a,lunge_b,lunge_a],['Stand tall','Step back and bend knees','Return to standing'],'floor','rep'),
('dumbbell-split-squat',['Dumbbell split squat'],[split_a,split_b,split_a],['Split stance','Lower straight down','Press up'],'dumbbell','rep'),
('step-up',['Step-up'],[step_a,step_b,step_a],['Lead foot on step','Stand through lead foot','Lower slowly'],'step','rep'),
('band-good-morning',['Band good morning'],[hinge_a,hinge_b,hinge_a],['Band secure; brace','Hinge at hips','Stand tall'],'bandfeet','rep'),
('bicycle-crunch',['Bicycle Crunch'],[bicycle_a,bicycle_b,bicycle_a],['Rotate toward bent knee','Switch sides','Alternate slowly'],'floor','rep'),
('bird-dog',['Bird dog'],[bird_a,bird_b,bird_a],['Hands and knees','Opposite arm and leg','Return slowly'],'floor','rep'),
('march-in-place',['March in place'],[march_a,march_b,march_a],['Lift one knee','Switch sides','Keep even pace'],'floor','rep'),
('mountain-climber',['Mountain climber'],[climber_a,climber_b,climber_a],['High plank','Alternate knees','Keep hips steady'],'floor','rep'),
('step-jack',['Step jack'],[jack_a,jack_b,jack_a],['Feet together','Step out; raise arms','Step back'],'floor','rep'),
('high-knees',['High knees'],[march_a,march_b,march_a],['Lift knee; opposite arm','Alternate under control','Keep upright'],'floor','rep'),
('treadmill-walk',['Treadmill walk'],[walk_a,walk_b,walk_a],['Natural arm swing','Alternate steps','Comfortable stride'],'treadmill','rep'),
('stationary-cycling',['Stationary cycling'],[bike_a,bike_b,bike_a],['Sit with steady torso','Turn pedals smoothly','Keep a steady rhythm'],'bike','rep'),
('kettlebell-swing',['Kettlebell swing'],[swing_a,swing_b,swing_a],['Hinge with bell close','Drive hips; arms relaxed','Hinge to reset'],'kettlebell','rep'),
('burpee',['Burpee'],[squat_a,burpee_c,push_a,burpee_c,squat_a],['Stand','Hands to floor','Step into plank','Step forward','Return to stand'],'floor','rep')
]
fontpath='/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'
boldpath='/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
def font(size,bold=False):return ImageFont.truetype(boldpath if bold else fontpath,size*S)
def draw_line(d,pts,color,width):d.line([(int(x*S),int(y*S)) for x,y in pts],fill=color,width=width*S,joint='curve')
def circle(d,p,r,color):x,y=p; d.ellipse(((x-r)*S,(y-r)*S,(x+r)*S,(y+r)*S),fill=color)
def render(slug,pose,label,gear,hold,idx):
 # Keep top text separated from movement and show the actual equipment.
 im=Image.new('RGB',(W*S,H*S),'#102522');d=ImageDraw.Draw(im)
 head,sh,hip,el,hand,knee,ankle,far_el,far_hand,far_knee,far_ankle=pose
 draw_line(d,[(20,221),(340,221)],'#49615a',2)
 if gear in ('bar','weighted','footbar','band','muscle'):
  y=87 if gear=='muscle' else 31
  draw_line(d,[(75,y),(285,y)],'#93ada1',5)
 if gear in ('lowbar','transition'):
  y=118 if gear=='lowbar' else 100
  draw_line(d,[(85,y),(275,y)],'#93ada1',5)
  draw_line(d,[(95,y),(95,220)],'#607b70',3)
  draw_line(d,[(264,y),(264,220)],'#607b70',3)
 if gear=='parallel':
  draw_line(d,[(118,126),(238,126)],'#93ada1',5);draw_line(d,[(122,126),(122,220)],'#607b70',3);draw_line(d,[(235,126),(235,220)],'#607b70',3)
 if gear=='lbar':
  draw_line(d,[(95,169),(157,169)],'#93ada1',5);draw_line(d,[(100,169),(100,220)],'#607b70',3);draw_line(d,[(152,169),(152,220)],'#607b70',3)
 if gear=='incline':
  draw_line(d,[(64,166),(134,166)],'#93ada1',6);draw_line(d,[(70,166),(70,220)],'#607b70',4);draw_line(d,[(128,166),(128,220)],'#607b70',4)
 if gear=='footbar':
  draw_line(d,[(210,220),(255,220)],'#93ada1',5)
 if gear=='wallright':draw_line(d,[(270,30),(270,221)],'#93ada1',5)
 if gear=='wallleft':
  draw_line(d,[(126,13),(126,221)],'#93ada1',5)
 if gear=='band':
  draw_line(d,[(177,31),(190,ankle[1]),(170,ankle[1]),(177,31)],'#ffc95b',2)
 if gear=='weighted':
  draw_line(d,[hip,(hip[0],hip[1]+35)],'#ffc95b',2)
  circle(d,(hip[0],hip[1]+40),9,'#ffc95b')
 if gear in ('overheadcable','bayesiancable','kickcable','lateralcable','flycable'):
  pulley={'overheadcable':(284,42),'bayesiancable':(284,212),'kickcable':(65,212),'lateralcable':(65,212),'flycable':(307,90)}[gear]
  draw_line(d,[(pulley[0],22),(pulley[0],221)],'#607b70',4)
  circle(d,pulley,5,'#93ada1');draw_line(d,[pulley,hand],'#ffc95b',2)
  if gear=='flycable':
   draw_line(d,[(145,149),(205,149)],'#93ada1',6)
   draw_line(d,[(143,149),(143,220)],'#607b70',3)
   draw_line(d,[(207,149),(207,220)],'#607b70',3)
   other=(350-hand[0],hand[1]);other_el=(350-el[0],el[1])
   draw_line(d,[(43,22),(43,221)],'#607b70',4)
   circle(d,(43,90),5,'#93ada1');draw_line(d,[(43,90),other],'#ffc95b',2)
   draw_line(d,[sh,other_el,other],'#f2e8cf',9)
 if gear in ('dumbbell','kettlebell'):
  circle(d,hand,8 if gear=='kettlebell' else 6,'#ffc95b')
  if gear=='dumbbell':circle(d,far_hand,5,'#ffc95b')
 if gear in ('bandfeet','bandchest','bandfront','bandseat','bandhands','suspension'):
  anchor={'bandfeet':ankle,'bandchest':(290,105),'bandfront':(50,110),'bandseat':(247,200),'bandhands':far_hand,'suspension':(80,15)}[gear]
  draw_line(d,[anchor,hand],'#ffc95b',2)
  if gear=='suspension':draw_line(d,[(95,15),far_hand],'#ffc95b',2)
 if gear=='chair':
  draw_line(d,[(96,180),(144,180)],'#93ada1',7);draw_line(d,[(102,180),(102,220)],'#607b70',4);draw_line(d,[(142,180),(142,220)],'#607b70',4)
 if gear=='step':
  draw_line(d,[(185,174),(253,174)],'#93ada1',7);draw_line(d,[(188,174),(188,220)],'#607b70',4);draw_line(d,[(250,174),(250,220)],'#607b70',4)
 if gear=='treadmill':
  draw_line(d,[(80,221),(270,221)],'#93ada1',7);draw_line(d,[(80,221),(80,90),(110,90)],'#607b70',4)
 if gear=='bike':
  circle(d,(180,192),25,'#49615a');circle(d,(180,192),3,'#93ada1')
  draw_line(d,[(131,142),(180,192),(219,105)],'#93ada1',4)
  draw_line(d,[(112,142),(149,142)],'#93ada1',5)
 # Ghost far limb gives depth; foreground joints make the motion readable.
 for a,b,c in [(sh,far_el,far_hand),(hip,far_knee,far_ankle)]:
  draw_line(d,[(a[0]+4,a[1]+2),b,c],'#4c8a79',9)
 draw_line(d,[sh,hip],'#c1f07b',15)
 draw_line(d,[sh,el,hand],'#f2e8cf',9)
 draw_line(d,[hip,knee,ankle],'#8cdec1',10)
 if slug=='one-leg-l-sit':
  draw_line(d,[hip,(175,114),(191,150)],'#4c8a79',8)
 for p in (sh,el,hip,knee,hand,ankle):circle(d,p,3,'#e6ffdd')
 circle(d,head,10,'#f2e8cf')
 # A dedicated lower text strip avoids obscuring any joints.
 d.rectangle((0,228*S,W*S,H*S),fill='#193b32')
 d.text((12*S,232*S),label,fill='#f2f8ec',font=font(11,True))
 d.text((317*S,232*S),'HOLD' if hold else 'FORM',fill='#b9ed91',font=font(9,True))
 return im.resize((W,H),Image.Resampling.LANCZOS)
def make(item):
 slug,aliases,poses,labels,gear,mode=item
 if (out/(slug+'.mp4')).exists():return None
 frames=[]
 fps=18
 if len(poses)==1:frames=[render(slug,poses[0],labels[0],gear,True,0)]*(fps*3)
 else:
  frames += [render(slug,poses[0],labels[0],gear,mode=='hold',0)]*9
  for i,(a,b) in enumerate(zip(poses,poses[1:])):
   for f in range(fps*2):
    t=(1-cos(pi*f/(fps*2-1)))/2
    p=tuple((x+(xx-x)*t,y+(yy-y)*t) for (x,y),(xx,yy) in zip(a,b))
    frames.append(render(slug,p,labels[i] if t<.55 else labels[i+1],gear,mode=='hold',i))
   frames += [render(slug,b,labels[i+1],gear,mode=='hold',i+1)]*(9 if mode=='rep' else 18)
 target=out/(slug+'.mp4')
 proc=subprocess.Popen(['ffmpeg','-hide_banner','-loglevel','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s',f'{W}x{H}','-r',str(fps),'-i','-','-an','-c:v','libx264','-profile:v','baseline','-pix_fmt','yuv420p','-crf','26','-movflags','+faststart','-threads','2',str(target)],stdin=subprocess.PIPE)
 for frame in frames:proc.stdin.write(frame.tobytes())
 proc.stdin.close()
 if proc.wait()!=0:raise RuntimeError(slug)
 return dict(slug=slug,aliases=aliases,author='GymQuest',license='Original illustration',licenseUrl='',source='',original='',kind='Illustrated position and movement guide',seconds=round(len(frames)/fps,2))

if __name__=='__main__':
 result=[r for item in items if (r:=make(item))]
 Path('/tmp/gq-illustration-clips.json').write_text(json.dumps(result,indent=2))
 print('Created',len(result),'illustrations')
