"""Build data/seed.json: the reports, emergencies and notes the app starts with.

Every note is a short summary written by hand from one report page. This script puts them in the
shape the app loads, then checks that each number in a note appears on the page it cites.

    python3 scripts/data/make_notes.py --reports data/reports

--reports is a folder of report text made by extract_text.sh. Without it, the file is still written
but the numbers are not checked, so use it whenever a note changes.

After this, `npm run db:setup` loads the notes. It adds new ones, refreshes ones nobody has edited,
and never overwrites a note a person changed in the app.
"""
import argparse
import json
import re
import sys
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]

# Where each fact comes from. The licence was read in each report before it was used.
S={
'igem22':dict(title="Implementation monitoring of 'Review of 10 years of reform' and 'Inquiry into the 2019-20 Victorian Fire Season', Progress Report 2022",publisher="Inspector-General for Emergency Management, State of Victoria",url="https://www.parliament.vic.gov.au/4a464c/contentassets/db39d901939c49cea2561d8963f3a6e3/reply_qon_2attacha.-pearce_25102023.pdf",licence="CC BY 4.0"),
'asthma17':dict(title="Review of response to the thunderstorm asthma event of 21-22 November 2016, Final Report",publisher="Inspector-General for Emergency Management, State of Victoria",url="https://www.health.vic.gov.au/sites/default/files/migrated/files/collections/research-and-reports/t/thunderstorm-asthma-igem-review-final-report-april-2017.pdf",licence="CC BY 3.0 AU"),
'asthma18':dict(title="Progress Report: Implementation of recommendations from the thunderstorm asthma review, May 2018",publisher="Inspector-General for Emergency Management, State of Victoria",url="https://www.health.vic.gov.au/sites/default/files/migrated/files/collections/research-and-reports/i/igem-progress-report--implementation-of-recommendations-from-the-review-of-response-to-2016-thunders.pdf",licence="CC BY 3.0 AU"),
'aidr22':dict(title="Major Incidents Report 2021-22",publisher="Australian Institute for Disaster Resilience",url="https://www.aidr.org.au/media/9574/aidr_major-incidents-report_2021-22.pdf",licence="CC BY 4.0"),
'igem26':dict(title="Implementation monitoring of 'Review of 10 years of reform' and 'Inquiry into the 2019-20 Victorian Fire Season', Progress Report 2026",publisher="Inspector-General for Emergency Management, State of Victoria",url="https://www.igem.vic.gov.au/publications/implementation-monitoring-10YR-FSI-Progress-report-2026",licence="CC BY 4.0"),
'aidr24':dict(title="Major Incidents Report 2023-24",publisher="Australian Institute for Disaster Resilience",url="https://www.aidr.org.au/media/11929/aidr_major-incidents-report_2023-24.pdf",licence="CC BY 4.0"),
'aidr25':dict(title="Major Incidents Report 2024-25",publisher="Australian Institute for Disaster Resilience",url="https://www.aidr.org.au/media/11931/aidr_major-incidents-report_2024-25.pdf",licence="CC BY 4.0"),
'parl26':dict(title="Inquiry into the 2026 summer fires across Victoria, July 2026",publisher="Parliament of Victoria",url="https://www.parliament.vic.gov.au/4aa6ba/contentassets/423be397df674b51994618e2b8d1591d/final---lcepc-60-06-2026-summer-fires-across-victoria_.pdf",licence="No open licence found, so facts only"),
'aidrbs':dict(title="Black Saturday, Victoria 2009",publisher="Australian Institute for Disaster Resilience",url="https://knowledge.aidr.org.au/resources/bushfire-black-saturday-victoria-2009/",licence="No open licence found, so facts only"),
'igem000':dict(title="Review of Victoria's emergency ambulance call answer performance: COVID-19 pandemic-related 000 demand surge, September 2022",publisher="Inspector-General for Emergency Management, State of Victoria",url="https://files.igem.vic.gov.au/2022-09/Review%20of%20Victoria%27s%20emergency%20ambulance%20call%20answer%20performance%20-%20COVID-19%20pandemic-related%20000%20demand%20surge.pdf",licence="CC BY 4.0"),
'tzv24':dict(title="Triple Zero Victoria Annual Report 2023-24",publisher="Triple Zero Victoria",url="https://www.parliament.vic.gov.au/4a244a/globalassets/tabled-paper-documents/tabled-paper-8930/triple-zero-victoria-annual-report-2023-24.pdf",licence="No open licence found, so facts only"),
'flood25':dict(title="State Emergency Management Plan Flood Sub-Plan, Edition 4, June 2025",publisher="State of Victoria (Emergency Management Victoria)",url="https://www.ses.vic.gov.au/documents/d/www/semp-flood-sub-plan-edition-4",licence="CC BY 4.0")}

# The emergencies on the timeline. Regions come from the place names in each report.
E=[
dict(key='link-2009-02-07',name='Black Saturday bushfires',hazard='bushfire',start='2009-02-07',end='2009-02-07',regions=['Hume','Gippsland','Loddon Mallee','Grampians','Barwon South West','Eastern Metro','Southern Metro'],area='Including Kinglake, Marysville, Churchill, Bendigo, Horsham and Narre Warren',summary='173 people died, more than 2,000 homes were destroyed and over 450,000 hectares burned. The CFA also lists a fire at Coleraine.',source='aidrbs',page=''),
dict(key='asthma2016',name='Thunderstorm asthma',hazard='health',start='2016-11-21',end='2016-11-22',regions=['North West Metro','Eastern Metro','Southern Metro','Barwon South West'],area='Metropolitan Melbourne and Geelong',summary='A sudden surge of people with breathing problems. 9,909 people went to public emergency departments in Melbourne and Geelong over two days, 3,270 more than the week before.',source='asthma17',page=2),
dict(key='fires2019',name='2019-20 bushfires',hazard='bushfire',start='2019-11-01',end='2020-02-29',regions=['Hume','Gippsland'],area="North East, Gippsland and Alpine regions",summary='More than 1.5 million hectares burned between November 2019 and February 2020. Five people died and about 313 primary residences were lost.',source='igem22',page=23),
dict(key='covid2020',name='COVID-19 pandemic',hazard='health',start='2020-01-25',end=None,regions=['Barwon South West','Eastern Metro','Gippsland','Grampians','Hume','Loddon Mallee','North West Metro','Southern Metro'],area='All of Victoria',summary='COVID-19 was a factor in the deaths of almost 4,000 Victorians by June 2022. At the worst point, in January 2022, only 39% of emergency ambulance calls to 000 were answered within five seconds. The target is 90%.',source='igem000',page='6 to 11'),
dict(key='storm2021jun',name='June 2021 storms and floods',hazard='storm',start='2021-06-09',end='2021-06-11',regions=['Gippsland'],area='Gippsland, with Traralgon badly affected',summary='A complex low brought strong winds, heavy rain and major flooding. People near Traralgon Creek were told to evacuate on 10 June.',source='flood25',page=44),
dict(key='storm2021oct',name='October 2021 storms',hazard='storm',start='2021-10-28',end='2021-11-08',regions=['Barwon South West','Grampians','Loddon Mallee','Southern Metro','Eastern Metro','North West Metro'],area='South-west and western Victoria, and metropolitan Melbourne',summary='Over 526,000 households lost power on 29 October, described as the state\'s biggest single outage. There were 10,563 requests for help.',source='aidr22',page=30),
dict(key='floods2022',name='October 2022 floods',hazard='flood',start='2022-10-06',end='2023-01-03',regions=['Loddon Mallee','Hume','North West Metro'],area='Including Rochester, Echuca, Shepparton-Mooroopna and the Maribyrnong River',summary='The emergency ran for 89 days. 64 of 79 council areas were affected and more than 1,500 flood rescues were carried out.',source='flood25',page=43),
dict(key='storm2024feb',name='February 2024 fires and storms',hazard='storm',start='2024-02-13',end='2024-02-17',regions=['Southern Metro','Eastern Metro','North West Metro','Gippsland','Loddon Mallee','Hume','Barwon South West','Grampians'],area='Every region had calls for help. The worst storm damage was in Mirboo North and Thorpdale',summary='Fires and severe storms hit on the same day. At the peak, more than 531,000 customers had no power.',source='aidr24',page=51),
dict(key='fires2025',name='2024-25 Grampians bushfires',hazard='bushfire',start='2024-12-17',end='2025-02-16',regions=['Grampians'],area='Grampians (Gariwerd) National Park and nearby towns',summary='Lightning started fires that burned about 135,000 hectares, around 80% of the national park. Four homes were hit.',source='aidr25',page=32),
dict(key='fires2026',name='January 2026 bushfires',hazard='bushfire',start='2026-01-09',end='2026-02-01',regions=['Hume','Loddon Mallee','Gippsland','Grampians','Barwon South West'],area='Including Longwood, Harcourt, Walwa, Dargo, Natimuk and the Otways',summary='One person died, 451 homes were destroyed and about 440,000 hectares burned.',source='parl26',page='1'),
]

N = []

def n(key,ev,typ,title,body,status,as_at,src,page,tags,link=None,rel=None):
    N.append(dict(key=key,event=ev,type=typ,title=title,body=body,status=status,as_at=as_at,source=src,page=page,tags=tags,link=link,relation=rel))
J22='2022-07-31';M18='2018-05-31';A17='2017-04-30'
# fires
D25='2025-12-31'
FP=dict(f1=13,f2=14,f3=14,f4=14,f5=15,f6=15,f7=15,f8=16,f9=16,f13=18,f14=18,f15=18)
def fr(k,title,finding,progress,status,page,tags): n(k,'fires2019','recommendation',title,f'**Finding:** {finding}'+(f' (2022 progress report, page {FP[k]})' if k in FP else '')+f'\n\n**Progress:** {progress}',status,D25,'igem26',page,tags)
fr('f1','Finish preparation before the season starts','training had left agencies well placed, but exercises showed gaps. Recruitment, briefings and plans should be finished before each season.','seven of eight actions are complete and one was closed.','complete',60,['preparedness','training'])
fr('f2','Make fuel management law work across land boundaries','complex and conflicting laws limited fuel reduction by fire agencies and private landholders.','the legal review is finished and advice has gone to government. The law itself has not changed yet, and the action is overdue.','in_progress',20,['fuel management','legislation'])
fr('f3','Make Safer Together work across agencies','the program was meant to be shared by all agencies, but uptake varied.','all six actions are complete, including a bushfire strategy for the whole sector.','complete',63,['fuel management','coordination'])
fr('f4','One body to coordinate fuel management','no single body made land managers and fire agencies plan together.','an Office of Bushfire Risk Management was set up. All four actions are complete.','complete',63,['fuel management','coordination'])
fr('f5','Help people understand fuel management','many people were unhappy with how fuel was managed on public land.','all five actions are complete, including shared guidance on how to talk with communities about bushfire risk.','complete',65,['fuel management','community information'])
fr('f6','Use more non-burning fuel treatments','mechanical treatment had not grown, even as safe burning days became fewer.','no action is left open. Eight are complete and two were closed.','complete',66,['fuel management'])
fr('f7','Better fuel management tools and cultural fire','there were gaps in the tools and models used for fuel management.','all seven actions are complete.','complete',67,['fuel management','traditional owners'])
fr('f8','Report fuel management the same way everywhere','it was hard to tell how well fuel management worked, because reporting was not consistent.','all three actions are complete.','complete',68,['fuel management'])
fr('f9','Update the bushfire risk target','the target for the risk left after fuel is reduced was hard for people to understand.','the review is finished and government has been advised. New targets are still being developed, and the action is overdue.','in_progress',20,['fuel management'])
fr('f10','Make clear who is responsible for what','people needed to know their own role in an emergency, as well as the role of agencies.','76 of 80 council emergency plans had been updated. The action stays open until the last four are done.','in_progress',23,['community information','planning'])
fr('f11','Review evacuation plans with the community','guidance was thorough, but the public was still confused about when to evacuate.','the police work is finished. A review of State of Disaster powers is still open and overdue.','in_progress',25,['evacuation','legislation'])
fr('f12','Clear up who does what at regional level','some people were unsure of roles at the regional tier, and it was underused during the fires.','all eight regional plans are updated. Four of 80 council plans were still to be finished.','in_progress',27,['command and control','planning'])
fr('f13','Hand over properly between shifts','incident management was not consistent between teams.','handover templates and training are in place. Training and simulation for incident teams is still open.','in_progress',29,['command and control','training'])
fr('f14','Manage fatigue in long emergencies','the fires put serious strain on people. A new system was needed for deploying them safely.','three of seven actions are complete. The other four were closed.','closed',76,['fatigue','workforce'])
fr('f15','Know how many people the next emergency needs','agencies did not share a clear picture of their capacity now or in future.','six of 21 core capabilities have been assessed, and two more were under way in late 2025.','in_progress',31,['workforce','preparedness'])
fr('f16','Work better across state borders','Victoria should fix shared operational problems with New South Wales and South Australia.','six of eight actions are complete. Joint exercises and shared systems are still open.','in_progress',78,['cross-border'])
fr('f17','Reach vulnerable people and tourists','information should reach everyone, including people who find it hard to understand or are isolated.','changes to the VicEmergency app and to VicTraffic are still open.','in_progress',35,['warnings','vulnerable people','community information'])
NR=['not ready yet']
n('f2q','fires2019','progress','Fuel reduction law: reviewed, but not changed','Government has been advised on possible changes to the law. The inspector will keep watching until changes are introduced.','in_progress',D25,'igem26',20,['fuel management','legislation']+NR,'f2','progress on')
n('f11q','fires2019','progress','Evacuation powers: the review is on hold','The review of State of Disaster powers has been suspended because of other priorities, and will restart later.\n\nA State of Disaster was declared from 10 January to 8 February 2026, before the review was finished.','in_progress','2026-02-28','igem26',25,['evacuation','legislation']+NR,'f11','progress on')
n('f16q','fires2019','progress','Border practice: not every neighbour covered','The action stays open until Victoria has taken part in practice scenarios with each of the four cross-border committees. In 2024 and 2025, activity focused on discussions.','in_progress',D25,'igem26',33,['cross-border','training']+NR,'f16','progress on')
n('f17q','fires2019','progress','Warnings app: other languages tested, not live','A pilot of the VicEmergency app had warnings in Arabic and simplified Chinese. The changes could not be added to the live app because of technical limits.\n\nThe December 2024 funding of $53 million will modernise the app and the system behind it. Design started in March 2026.','in_progress','2026-03-31','igem26',35,['warnings','vulnerable people']+NR,'f17','progress on')
# asthma
def ar(k,title,rec,status,page,tags): n(k,'asthma2016','recommendation',title,f'**Recommended:** {rec}\n\n**Progress:** listed as {"ongoing" if status=="in_progress" else status} in 2018.',status,M18,'asthma18',page,tags)
ar('a1','Keep hospitals and health services in touch','set up regular forums and joint planning, so information flows both ways in an emergency.','complete',4,['information sharing','health'])
ar('a2','Link all hospitals in one online system','a central online system so hospitals get timely information, including patient numbers and Code Brown activations.','complete',4,['information sharing','health'])
ar('a3','Give pharmacies a role in emergencies','define what community pharmacies do in an emergency and include them in planning.','complete',4,['health','planning'])
ar('a4','Tell all agencies early about a developing incident','one process that sends early information to every relevant agency.','closed',4,['information sharing','coordination'])
ar('a5','Share information fast, at any hour','bring the right people together quickly in a health emergency, including outside business hours.','complete',5,['information sharing','health'])
ar('a6','Scale up early, scale down later','step up the response early in fast-moving health emergencies. It can always be scaled back.','complete',5,['command and control','health'])
ar('a7','Make Code Brown plans clearer','set out what triggers a Code Brown, who is responsible and how to step it up or down.','complete',5,['health','planning'])
ar('a8','Put health warnings on the shared warning platform','use the same platform and warning levels as other emergencies.','complete',5,['warnings','health'])
ar('a9','Warn people about emergencies that spread fast','change systems so warnings and health advice work for sudden, widespread events.','complete',5,['warnings','health'])
ar('a10','Build one live picture from many data sources','a technology solution that combines ambulance, weather, hospital, pollen and call data.','in_progress',6,['information sharing','technology'])
ar('a11','Monitor pollen and forecast the risk','standard pollen monitoring, better forecasts, and forecasts that trigger warnings.','complete',6,['forecasting','warnings','health'])
ar('a12','Teach the public about thunderstorm asthma','a full strategy that includes a public education campaign.','complete',6,['community information','health'])
ar('a13','Measure whether the changes work','set measures for information sharing, warnings and health advice.','in_progress',6,['health'])
ar('a14','Use the same systems for every type of emergency','bring health emergencies into the resources and systems used for fires and storms.','in_progress',7,['coordination','health'])
ar('a15','Make the quick fixes official','write the workarounds used that night into normal arrangements.','complete',7,['workforce','health'])
ar('a16','Know what can be shared under privacy law','review information sharing rules so staff know what is allowed in an emergency.','in_progress',7,['information sharing','legislation'])
n('f11p','fires2019','progress','Evacuation: what had been done by 2022','After the fires, the most common complaint was poor information about road access.\n\n- Three evacuation exercises with agencies and community members\n- A joint briefing before each summer with the Bureau of Meteorology and fire agencies\n- More staff trained in evacuation and traffic management\n- First trial of an evacuation simulation tool finished\n\n**Still open:** the review of State of Disaster powers, planned for June 2023.','in_progress',J22,'igem22',17,['evacuation','training'],'f11','progress on')
n('f14p','fires2019','progress','Fatigue: what had been done by 2022','- Safety and fatigue was the theme of the 2021-22 pre-season briefings\n- Software to spot health and safety trends across agencies was being tested\n- Research into rostering elsewhere was finished\n\nTwo actions were closed with no further work planned. Two were still open.','in_progress',J22,'igem22',18,['fatigue','workforce'],'f14','progress on')
n('f17p','fires2019','progress','Vulnerable people: what had been done by 2022','- The Victorian warning rules were updated in August 2021\n- Work on the VicEmergency app and website, to suit people from different language backgrounds, was due by June 2023\n- All 344 satellite community Wi-Fi sites were resolved by August 2022\n\nFive actions were still open.','in_progress',J22,'igem22',20,['warnings','vulnerable people','telecommunications'],'f17','progress on')
n('a0','asthma2016','lesson','The public got very little warning','Very little public information, warning or health advice went out on 21 November. The early impact was not fully understood or widely shared, and emergency arrangements were not formally activated or quickly stepped up.\n\n**Lesson:** even basic advice, such as telling people to expect delays, helps them make their own decisions.','not_stated',A17,'asthma17',3,['warnings','community information'])
n('a2p','asthma2016','progress','Hospital system: complete by 2018','The 2018 follow-up lists this recommendation as **complete**.','complete',M18,'asthma18',4,['information sharing','health'],'a2','progress on')
n('a4p','asthma2016','progress','Early notification: closed, only partly done','The 2018 follow-up lists this as **closed**. The agency considered its existing notification process robust and planned no changes in response. The inspector said it would keep watching this in future emergencies.','closed',M18,'asthma18',4,['information sharing','coordination'],'a4','progress on')
# storms
n('s1','storm2021jun','lesson','What the June 2021 storm review found','After the June 2021 storms, a learning review named areas to improve:\n\n- weather intelligence\n- command and control when several emergencies happen at once\n- clean-up in affected areas\n- financial support\n\nDamage to critical infrastructure affected communication, and some customers had long power cuts.\n\nSome communities were grateful for the support they received.','not_stated','2022-06-30','aidr22',30,['command and control','forecasting','recovery','power outage','phones and power'])
n('s2','storm2021jun','progress','Better wind warnings','The state emergency service and the Bureau of Meteorology were looking at extra triggers for severe wind warnings, including wind direction, how long it lasts and earlier rain.','in_progress','2022-06-30','aidr22',30,['forecasting','warnings'],'s1','follows')
n('s3','storm2021jun','progress','First state to use the national warning system','Victoria was the first state to adopt the Australian Warning System, with the same warning levels and icons for flood, storm, bushfire, cyclone and heat.','not_stated','2022-06-30','aidr22',30,['warnings'],'s1','follows')
n('s4','storm2021jun','progress','Keeping phones working in emergencies','The Victorian Government was pursuing several ways to make phone networks more resilient, including mobile coverage programs and the Connecting Victoria program.','in_progress','2022-06-30','aidr22',30,['telecommunications'],'s1','follows')
n('s5','storm2021oct','lesson','June lessons were used in October','Over 526,000 households lost power on 29 October 2021.\n\nWhen the storms hit, many of the issues found in June were addressed. Interstate crews were deployed quickly, agencies worked together at local command points, and generators were rolled out through an improved process.','not_stated','2022-06-30','aidr22',30,['coordination','power outage','phones and power'],'s1','applies')
# floods
n('w1','floods2022','lesson','Local water rescue cells speed up rescues','Rescue cells set up close to the flooding were first tried in October 2022, and sped up water rescue in a large flood.','not_stated','2025-06-30','flood25',34,['rescue','coordination'])
n('w1p','floods2022','progress','Rescue cells are now in the state flood plan','The 2025 flood plan says controllers can suggest rescue cells near likely rescue areas. Victoria Police decides whether to set them up, and the plan lists the people each cell should include.','not_stated','2025-06-30','flood25',33,['rescue','planning'],'w1','follows')
n('w2','floods2022','lesson','Plan for life support customers if floods cut power','This is a risk the flood plan prepares for. It does not say this happened in October 2022.\n\nFloods can cause long, widespread outages. People who rely on ventilators or other medical devices are among those most at risk. The plan has the health department work with partners to support them.','not_stated','2025-06-30','flood25',34,['vulnerable people','power outage','health'])
n('w3','floods2022','lesson','The scale of the October 2022 response','- 20,062 requests for help\n- 147 of 150 state emergency service units took part\n- 976 properties could not be lived in\n- 4,419 km of public roads and 12,230 agricultural properties affected','not_stated','2025-06-30','flood25',43,['response','recovery'])
# covid
n('v1','covid2020','lesson','Triple Zero could not keep up with ambulance calls','On 14 January 2022, 139 calls waited more than 10 minutes to be answered. The longest waited over 76 minutes.\n\nThe review looked at 40 emergencies linked to slow answers, agency decisions or ambulance shortages. 33 of those people died. It did not decide whether delays caused any death, because that is for the coroner.\n\n**Main cause:** there were not enough ambulance call-takers for the demand.','not_stated','2022-09-03','igem000','6 to 12',['health','workforce','triple zero'])
n('v2','covid2020','lesson','The Triple Zero review made 8 recommendations','1. Ask the Australian Government to change how 000 calls are queued and followed up\n2. Report publicly on staffing and plans for surges\n3. Bring the 000 service into health emergency planning\n4. Measure what happens to patients, not only how fast calls are answered\n5. Give one health commander responsibility for 000 demand\n6. Settle who manages 000 demand, and tell people when to call\n7. Research better shift patterns for call-takers\n8. Prepare recorded messages that can be changed quickly\n\nThe government supported all of them in principle in September 2022. They are not on the status board, because no public progress report was found when this was checked in December 2026.','not_stated','2022-09-03','igem000','21 to 29',['health','triple zero','planning','no progress report'])
n('v3','covid2020','progress','Ambulance calls are answered quickly again','Share of emergency ambulance calls answered within five seconds, across the state:\n\n- 2021-22: 64.2%\n- 2022-23: 96.4%\n- 2023-24: 97.2%\n\nThe target is 90%.','not_stated','2024-06-30','tzv24',120,['health','triple zero'],'v1','follows')
n('v4','covid2020','lesson','Plan for emergencies that last for months','The 000 service had handled surges that lasted hours, days or a few weeks. In its 17 years it had never faced one that lasted more than 12 months.\n\n**Lesson:** the review found chances were missed in 2020 to hire and train more ambulance call-takers, partly because of how the service was funded.','not_stated','2022-09-03','igem000','6 and 11',['workforce','planning','triple zero'])
# 2024 and 2026
n('e1','storm2024feb','lesson','Half a million customers lost power at once','High winds brought down powerlines and damaged six transmission towers near Anakie. At the peak, more than 531,000 customers were without power.\n\nThe power emergency and the bushfires had to be managed at the same time.','not_stated','2024-06-30','aidr24',51,['power outage','phones and power','command and control'])
n('e2','storm2024feb','progress','What was reviewed after February 2024','A review looked at how the power outages were handled. A second review looked at how phone and energy problems were managed together, and drew 48 insights from 540 observations.','not_stated','2024-06-30','aidr24',49,['telecommunications','power outage'],'e1','follows')
n('z1','fires2026','lesson','Phone towers lost power in the fire areas','Parliament\'s inquiry found that several mobile towers in the fire areas lost power and did not have enough battery or generator backup.\n\nIt also found that crews had trouble communicating at the Longwood, Natimuk and Harcourt fires.','not_stated','2026-07-31','parl26','xxiii',['telecommunications','power outage','phones and power'])
n('z2','fires2026','lesson','The 2026 inquiry made 80 recommendations','Parliament\'s inquiry into the January 2026 fires made 93 findings and 80 recommendations in July 2026.\n\nThey are not on the status board, because these notes have no progress report for them.','not_stated','2026-07-31','parl26','xiii to xxxv',['recovery','no progress report'])
# timeline link-only
L=[]

seed = dict(sources=S, events=E, notes=N, link_only=L)

# Report file for each source, and how far its printed page numbers are from the PDF page numbers.
OFFSETS = {'igem22':('igem_progress_2022',0),'asthma17':('igem_asthma_2017',10),'asthma18':('igem_asthma_progress',10),'aidr22':('aidr_2021_22',4),'igem26':('igem_progress_2026',0),'aidr24':('aidr_2023_24',5),'aidr25':('aidr_2024_25',7),'flood25':('semp_flood_ed4',0),'igem000':('igem_000_2022',0),'tzv24':('tzv_2023_24',2)}
# Sources read on a web page, or with roman page numbers, are checked by hand.
BY_HAND = ('parl26', 'aidrbs')


def pages_for(page):
    """Turns 12, '6 to 11' or '6 and 11' into a list of page numbers."""
    numbers = [int(n) for n in re.findall(r'\d+', str(page))]
    return list(range(numbers[0], numbers[1] + 1)) if ' to ' in str(page) else numbers


def check(reports):
    """Lists every number in a note that is not on the page it cites, and every broken link."""
    text = {k: (reports / f'{name}.txt').read_text(errors='replace').split('\f') for k, (name, _) in OFFSETS.items()}
    keys = {n['key'] for n in N}
    problems = []
    for item in N + E:
        words = item.get('body', item.get('summary'))
        if item.get('link') and item['link'] not in keys:
            problems.append(f"{item['key']}: links to a note that does not exist")
        if item['source'] in BY_HAND:
            continue
        offset = OFFSETS[item['source']][1]
        page = ' '.join(text[item['source']][p + offset - 1] for p in pages_for(item['page'])).replace(',', '')
        # A page number of an earlier report is not a fact from this page.
        words = re.sub(r' \(2022 progress report, page \d+\)', '', words)
        for number in re.findall(r'\d[\d,\.]*\d|\d', words):
            if number.replace(',', '').strip('.') not in page:
                problems.append(f"{item['key']}: {number} is not on page {item['page']}")
    return problems


# Years that only say when a follow-up or a check happened, read and accepted by a person.
ACCEPTED = re.compile(r'^(a\d+p?: 2018|w1p: 2025|v2: 2026) ')

if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    parser.add_argument('--reports', type=Path, help='folder of report text files')
    args = parser.parse_args()
    if args.reports:
        problems = [p for p in check(args.reports) if not ACCEPTED.match(p)]
        if problems:
            sys.exit('Fix these before using the notes:\n' + '\n'.join(problems))
        print('Every number is on the page it cites.')
    else:
        print('Numbers were not checked. Use --reports to check them.')
    (ROOT / 'data/seed.json').write_text(json.dumps(seed, indent=1, ensure_ascii=False))
    print(len(N), 'notes', dict(Counter(n['event'] for n in N)))
