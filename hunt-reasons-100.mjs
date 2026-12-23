// Student lab (RC45): the answers to “Why is it wrong?”. Three short reasons for every asked part, in Romanian and English.
// [Romanian, English, number of the error it explains]. Without a number the reason is false for this part: the requirement it speaks of is met
// (hunt-check-100.mjs measures that). A part that meets its requirement has three false reasons, so the list itself never tells whether there is an error.
const L={
'wall-bracket':[
 ['Gaura este la mai puțin de 13 mm de marginea plăcii, iar placa se poate rupe.','The hole is less than 13 mm from the edge of the plate, so the plate may break.'],
 ['Nervura acoperă o parte din gaură, iar șurubul nu intră din față.','The gusset covers part of the hole, so the screw cannot go in from the front.',0],
 ['Nervura este mai subțire de 5 mm și se rupe sub sarcină.','The gusset is thinner than 5 mm and breaks under load.']],
'box-lid':[
 ['Rama are joc prea mic față de cutie, iar capacul se poate bloca.','The lip has too little clearance to the box, so the lid may jam.',0],
 ['Rama are joc prea mare față de cutie, iar capacul stă liber și cade.','The lip has too much clearance to the box, so the lid is loose and falls off.'],
 ['Pereții cutiei sunt mai subțiri de 2 mm și se îndoaie la închidere.','The box walls are thinner than 2 mm and bend when the lid is closed.']],
'stepped-shaft':[
 ['Fusul este prea gros, iar rulmentul nu intră pe el.','The journal is too thick, so the bearing does not go on it.'],
 ['Fusul este prea scurt, iar rulmentul nu încape pe el.','The journal is too short, so there is no room for the bearing.'],
 ['Fusul este prea subțire, iar arborele joacă în rulment.','The journal is too thin, so the shaft is loose in the bearing.',0]],
'hose-adapter':[
 ['Alezajul mufei nu este destul de adânc, iar furtunul iese din el.','The bore of the socket is not deep enough, so the hose slips out.'],
 ['Între cele două alezaje rămâne prea puțin material și piesa se poate rupe.','Too little material is left between the two bores, so the part may break.',0],
 ['Ștuțul de sus are diametrul greșit, iar furtunul nu se potrivește pe el.','The upper spigot has the wrong diameter, so the hose does not fit on it.']],
'base-plate':[
 ['Lipsește lamarea, iar capul șurubului rămâne deasupra plăcii.','The counterbore is missing, so the screw head stays above the plate.',0],
 ['Gaura este prea îngustă, iar șurubul M8 nu trece prin ea.','The hole is too narrow, so the M8 screw does not pass through it.'],
 ['Gaura nu este la locul ei și nu se potrivește cu piesa de dedesubt.','The hole is out of position and does not match the part below.']],
'pipe-flange':[
 ['Găurile nu sunt la distanțe egale și nu se potrivesc cu cealaltă flanșă.','The holes are not equally spaced and do not match the other flange.'],
 ['Alezajul nu trece prin toată piesa, iar curgerea este blocată.','The bore does not go through the whole part, so the flow is blocked.'],
 ['Butucul este mai scund decât cere textul și ține prost țeava.','The hub is lower than the text asks and holds the pipe badly.']],
'clevis':[
 ['Găurile din urechi nu sunt pe aceeași axă, iar bolțul nu trece.','The holes in the ears are not on one axis, so the pin does not pass.'],
 ['Gaura este prea aproape de marginea urechii, iar urechea se poate rupe.','The hole is too close to the edge of the ear, so the ear may break.'],
 ['Spațiul dintre urechi este prea mic, iar piesa dintre ele nu încape.','The space between the ears is too small, so the part between them does not fit.']],
'anchor-lug':[
 ['Gaura este prea îngustă, iar șurubul M16 nu trece prin ea.','The hole is too narrow, so the M16 bolt does not pass through it.'],
 ['Placa verticală este mai subțire de 12 mm și se îndoaie sub sarcină.','The vertical plate is thinner than 12 mm and bends under load.'],
 ['Gaura este prea aproape de margine, iar șurubul poate rupe urechea.','The hole is too close to the edge, so the bolt may tear the lug.',0]],
'pipe-clamp':[
 ['Interiorul este prea larg, iar țeava de 40 mm alunecă în colier.','The inside is too wide, so the 40 mm pipe slips in the clamp.'],
 ['Interiorul are fețe plane, iar țeava de 40 mm nu încape în colier.','The inside has flat faces, so the 40 mm pipe does not fit in the clamp.',0],
 ['Urechile sunt mai subțiri de 6 mm și se îndoaie când strângi șurubul.','The ears are thinner than 6 mm and bend when the bolt is tightened.']],
'shaft-coupling':[
 ['Alezajul este prea îngust, iar arborele de 10 mm nu intră.','The bore is too narrow, so the 10 mm shaft does not go in.',0],
 ['Alezajul este prea larg, iar arborele de 10 mm joacă în el.','The bore is too wide, so the 10 mm shaft is loose in it.'],
 ['Alezajul nu este destul de adânc, iar arborele nu intră până la capăt.','The bore is not deep enough, so the shaft does not go all the way in.']],
'manifold-block':[
 ['Gaura de prindere nu este destul de adâncă, iar șurubul nu prinde bine.','The fixing hole is not deep enough, so the screw does not hold well.'],
 ['Racordul nu ajunge în canal, iar uleiul nu poate trece.','The port does not reach the channel, so the oil cannot pass.'],
 ['Între canal și gaură rămâne prea puțin material, iar peretele poate ceda.','Too little material is left between channel and hole, so the wall may give way.',0]],
'guide-rail':[
 ['Gaura este prea îngustă, iar șurubul M6 nu trece prin ea.','The hole is too narrow, so the M6 screw does not pass through it.'],
 ['Lipsește lamarea, iar capul șurubului lovește căruciorul.','The counterbore is missing, so the screw head hits the carriage.',0],
 ['Gaura nu este pe axa barei, iar șina se montează strâmb.','The hole is not on the axis of the bar, so the rail is mounted crooked.']],
'bearing-block':[
 ['Locașul este prea îngust, iar rulmentul de 22 mm nu intră.','The pocket is too narrow, so the 22 mm bearing does not go in.'],
 ['Axa arborelui nu este la 30 mm de sol, iar arborele nu se aliniază.','The shaft axis is not 30 mm above the ground, so the shaft is not aligned.'],
 ['Gaura nu trece prin peretele din spate, iar arborele se oprește în el.','The hole does not go through the back wall, so the shaft stops there.']],
'v-block':[
 ['Canalul în V nu are 90°, iar piesa rotundă nu stă centrată.','The V groove is not 90°, so a round part does not sit centred.'],
 ['Sub degajare rămâne prea puțin material, iar blocul se poate rupe.','Too little material is left under the relief, so the block may break.'],
 ['Un canal lateral nu are adâncimea cerută, iar clema nu prinde.','A side groove does not have the required depth, so the clamp does not grip.']],
'door-hinge':[
 ['Bolțul este mai gros de 5 mm, iar inelele nu se pot monta pe el.','The pin is thicker than 5 mm, so the knuckles cannot be put on it.'],
 ['Sunt mai puține inele decât cere textul, iar foile se desprind.','There are fewer knuckles than the text asks, so the leaves come apart.'],
 ['Foaia intră în inelele celeilalte foi, iar balamaua nu se rotește.','The leaf enters the knuckles of the other leaf, so the hinge does not turn.',0]],
'belt-pulley':[
 ['Un disc subțire închide alezajul, iar arborele nu poate trece.','A thin disc closes the bore, so the shaft cannot pass.',0],
 ['Spița atinge butucul doar pe o linie, deci nu este unită cu el.','The spoke touches the hub only along a line, so it is not joined to it.',1],
 ['Canalul de pană nu se deschide spre alezaj, deci pana nu intră.','The keyway does not open to the bore, so the key does not go in.',2]],
'bearing-cover':[
 ['Găurile nu sunt pe cercul cerut, iar șuruburile nu se potrivesc.','The holes are not on the required circle, so the screws do not match.'],
 ['Lipsește canalul pentru inelul O, iar lubrifiantul se scurge.','The groove for the O-ring is missing, so the lubricant leaks.',0],
 ['Gulerul este mai scurt decât cere textul, iar capacul nu se centrează.','The collar is shorter than the text asks, so the cover is not centred.']],
'cable-arm':[
 ['Deasupra canalului rămâne prea puțin material, iar brațul se poate rupe.','Too little material is left above the groove, so the arm may break.',0],
 ['Canalul nu este destul de adânc, iar cablul iese în afara brațului.','The groove is not deep enough, so the cable sticks out of the arm.'],
 ['Canalul nu este la 10 mm de placă, iar cablul ajunge în alt loc.','The groove is not 10 mm from the plate, so the cable ends up elsewhere.']],
'splice-plate':[
 ['Găurile sunt prea apropiate una de alta, iar tabla se rupe între ele.','The holes are too close to each other, so the plate breaks between them.'],
 ['Găurile sunt prea înguste, iar șurubul M16 nu trece prin ele.','The holes are too narrow, so the M16 bolt does not pass through them.'],
 ['Găurile sunt prea aproape de margine, iar tabla se poate rupe acolo.','The holes are too close to the edge, so the plate may break there.',0]],
'slotted-plate':[
 ['Fanta este prea aproape de gaura centrală, iar peretele se poate rupe.','The slot is too close to the centre hole, so the wall may break.'],
 ['Fanta este mai scurtă de 30 mm, iar piesa nu se poate regla destul.','The slot is shorter than 30 mm, so the part cannot be adjusted enough.'],
 ['Fanta este mai îngustă de 9 mm, iar șurubul nu trece prin ea.','The slot is narrower than 9 mm, so the screw does not pass through it.']],
'phone-stand':[
 ['Locașul este mai îngust decât cere textul, iar telefonul nu încape.','The slot is narrower than the text asks, so the phone does not fit.'],
 ['Spătarul nu are înclinarea cerută, iar telefonul poate cădea.','The back does not have the required tilt, so the phone may fall.'],
 ['Deschiderea din buză este prea îngustă, iar cablul nu trece.','The opening in the lip is too narrow, so the cable does not pass.']],
'wall-hook':[
 ['Brațul acoperă una dintre găuri, iar șurubul nu poate fi pus.','The arm covers one of the holes, so the screw cannot be put in.'],
 ['Brațul este prea subțire și cedează la o sarcină de 5 kg.','The arm is too thin and gives way under a load of 5 kg.'],
 ['Vârful se ridică mai puțin decât cere textul, iar haina alunecă.','The tip rises less than the text asks, so the coat slips off.']]
};
/** id of the case → [{ro, en, error}]; `error` is the number of the error in truth.errors, or null for a false reason. */
export const REASONS=Object.fromEntries(Object.entries(L).map(([id,l])=>[id,l.map(([ro,en,error=null])=>({ro,en,error}))]));
