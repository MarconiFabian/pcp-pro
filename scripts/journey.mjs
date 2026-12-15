export function installJourney(runtime){
 const schema='planningHours:Cs().finite()',keys='servicePhase.planningStageTogether.';
 if(!runtime.includes(schema)||!runtime.includes(keys))throw Error('Campos de jornada não encontrados no parser.');
 return runtime.replace(schema,'planningJourney:Zo().max(2e7).optional(),planningJourneyByDay:Zo().max(2e7).optional(),'+schema)
 .replace(keys,'servicePhase.planningJourney.planningJourneyByDay.planningStageTogether.');
}
