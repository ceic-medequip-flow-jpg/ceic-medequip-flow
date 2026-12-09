import { useState, useMemo, useEffect } from 'react';
import { AlertTriangle, CheckCircle, Search, X } from 'lucide-react';
import { normUpper, trimText, formatItemLocation } from '../../utils/helpers';
import { SearchDropdown } from '../../components/SharedUI';

export const ReturnView = ({ inventory, onReturnByTag, showNotification, initialData }) => {
    const [typedTag, setTypedTag] = useState('');
    const [step, setStep] = useState(1);
    const [isDefective, setIsDefective] = useState(false);
    const [defectDesc, setDefectDesc] = useState('');
    const [returnedAllAccessories, setReturnedAllAccessories] = useState(true);
    const [unitNotified, setUnitNotified] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);

    // Novos estados para a gestão do kit
    const [kitParts, setKitParts] = useState([]);
    const [selectedKitTags, setSelectedKitTags] = useState(new Set());
    const [extraTagsToReturn, setExtraTagsToReturn] = useState([]);
    const [extraTagSearch, setExtraTagSearch] = useState('');

    useEffect(() => {
        if (initialData) {
            setTypedTag(normUpper(initialData.tag || initialData.type || ''));
            if (initialData.tag) proceed(initialData.tag);
            if (initialData.hasDefect) { setIsDefective(true); setDefectDesc(initialData.defectDesc || ''); }
        }
    }, [initialData]);

    const [patientDamage, setPatientDamage] = useState(false);
    const [notificationNumber, setNotificationNumber] = useState('');
    const returnOptions = useMemo(() => {
        return (inventory || [])
            .filter(item => item?.tag)
            .map(item => ({
                value: normUpper(item.tag),
                label: `${normUpper(item.tag)} - ${normUpper(item.type)} (${trimText(item.model) || '-'})`
            }))
            .sort((a, b) => a.label.localeCompare(b.label));
    }, [inventory]);

    const found = useMemo(() => {
        const tagUpper = normUpper(typedTag);
        if (!tagUpper) return null;
        return inventory.find(i => normUpper(i.tag) === tagUpper);
    }, [typedTag, inventory]);

    const proceed = (overrideTag) => {
        const tagToUse = typeof overrideTag === 'string' ? overrideTag : typedTag;
        if (!tagToUse.trim()) { showNotification('error', 'Digite a TAG do equipamento.'); return; }

        const foundItem = typeof overrideTag === 'string' ? inventory.find(i => normUpper(i.tag) === normUpper(tagToUse)) : found;

        if (!foundItem) { showNotification('error', 'TAG não encontrada.'); return; }
        if (foundItem && (foundItem.status === 'cleaning' || foundItem.status === 'maintenance')) {
            showNotification('error', `A TAG ${foundItem.tag} já está em ${foundItem.status === 'cleaning' ? 'higienização' : 'manutenção'}.`);
            return;
        }

        // Detecta partes do kit no mesmo local/paciente
        const t = normUpper(foundItem.type);
        let expectedTypes = [];
        if (t.includes('CAPNOGRAFIA')) {
            expectedTypes = ['MÓDULO DE CAPNOGRAFIA', 'MODULO DE CAPNOGRAFIA', 'CABO DE CAPNOGRAFIA', 'CELULA DE CAPNOGRAFIA', 'CÉLULA DE CAPNOGRAFIA'];
        } else if (t === 'VENTILADOR PULMONAR INVASIVO' || t === 'CASSETE EXPIRATÓRIO' || t.includes('BACKUP - VENTILADOR MEC')) {
            expectedTypes = ['VENTILADOR PULMONAR INVASIVO', 'CASSETE EXPIRATÓRIO', 'UMIDIFICADOR'];
        } else if (t === 'ALTO FLUXO' || t === 'UMIDIFICADOR') {
            expectedTypes = ['ALTO FLUXO', 'VENTILADOR PULMONAR INVASIVO', 'UMIDIFICADOR'];
        } else if (t === 'MONITOR DE TRANSPORTE' || t === 'MODULO MULTIPARAMETRICO') {
            expectedTypes = ['MONITOR DE TRANSPORTE', 'MODULO MULTIPARAMETRICO'];
        }

        let parts = [];
        if (expectedTypes.length > 0) {
            parts = inventory.filter(e =>
                e.status === foundItem.status &&
                e.location === foundItem.location &&
                e.patient_mv === foundItem.patient_mv &&
                Boolean(foundItem.patient_mv) &&
                expectedTypes.some(et => normUpper(e.type).includes(et)) &&
                e.tag !== foundItem.tag
            );
        }

        setKitParts(parts);
        setSelectedKitTags(new Set()); // Inicia sem selecionar os acessórios, o usuário deve selecionar
        setExtraTagsToReturn([]);
        setExtraTagSearch('');
        setStep(2);
    };

    const handleKitPartToggle = (tag) => {
        setSelectedKitTags(prev => {
            const next = new Set(prev);
            if (next.has(tag)) next.delete(tag);
            else next.add(tag);
            return next;
        });
    };

    const confirm = async () => {
        if (!found) { showNotification('error', 'TAG não encontrada.'); return; }
        if (isDefective && !defectDesc.trim()) { showNotification('error', 'Descreva o defeito.'); return; }
        if (found.status === 'cleaning' || found.status === 'maintenance') {
            showNotification('error', `A TAG ${found.tag} já está em ${found.status === 'cleaning' ? 'higienização' : 'manutenção'}.`);
            return;
        }

        setIsSubmitting(true);

        // Retorna o item principal
        const ok = await onReturnByTag({
            tag: normUpper(typedTag), hasDefect: isDefective, defectDescription: defectDesc.trim(),
            returnedAllAccessories, unitNotified, patientDamage, notificationNumber
        });

        if (ok) {
            // Retorna as partes do kit selecionadas
            for (const kitItem of kitParts) {
                if (selectedKitTags.has(kitItem.tag)) {
                    await onReturnByTag({
                        tag: kitItem.tag, hasDefect: isDefective, defectDescription: defectDesc.trim(),
                        returnedAllAccessories, unitNotified, patientDamage, notificationNumber
                    });
                }
            }

            // Retorna TAGs extras avulsas informadas
            for (const extraTag of extraTagsToReturn) {
                if (extraTag !== normUpper(typedTag)) {
                    await onReturnByTag({
                        tag: extraTag, hasDefect: false, defectDescription: '', // Assumimos sem defeito para as extras por padrão
                        returnedAllAccessories: true, unitNotified: false, patientDamage: false, notificationNumber: ''
                    });
                }
            }

            setTypedTag(''); setStep(1); setIsDefective(false); setDefectDesc(''); setReturnedAllAccessories(true);
            setUnitNotified(false); setPatientDamage(false); setNotificationNumber('');
            setKitParts([]); setSelectedKitTags(new Set()); setExtraTagsToReturn([]); setExtraTagSearch('');
        }

        setIsSubmitting(false);
    };

    return (
        <div className="w-full max-w-screen-xl mx-auto px-4 sm:px-6 lg:px-8 pb-20 animate-fade-in">
            <h2 className="text-2xl font-bold text-gray-800 mb-6">Devolução e Triagem (CEIC)</h2>
            <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
                {step === 1 && (
                    <div className="space-y-4">
                        <label className="label">Digite a TAG do Equipamento</label>
                        <div className="relative">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 z-20 pointer-events-none" size={16} />
                            {initialData ? (
                                <input
                                    type="text"
                                    value={normUpper(initialData.tag || initialData.type || '')}
                                    readOnly
                                    className="input w-full pl-12 font-mono uppercase bg-gray-100 cursor-not-allowed text-gray-500"
                                />
                            ) : (
                                <SearchDropdown value={normUpper(typedTag)} onChange={(val) => setTypedTag(normUpper(val))}
                                    options={returnOptions} placeholder="Pesquisar TAG (ex.: EVNI…, EETV…, ECEX…)"
                                    className="w-full pl-12 font-mono uppercase" />
                            )}
                        </div>
                        <button onClick={proceed} className="btn-primary w-full">AVANÇAR PARA TRIAGEM</button>
                    </div>
                )}
                {step === 2 && (
                    <div className="space-y-6">
                        <div className="bg-gray-50 p-4 rounded-xl text-center">
                            <p className="text-sm text-gray-500">Item Principal da Devolução</p>
                            <p className="text-xl font-bold text-gray-800">{found?.tag}</p>
                            <p className="text-xs text-gray-400 mt-1">Modelo: {found?.model} • Setor atual: {found ?
                                formatItemLocation(found) : '-'}</p>
                        </div>

                        {kitParts.length > 0 && (
                            <div className="bg-orange-50 border border-orange-200 p-4 rounded-xl space-y-3">
                                <h3 className="text-sm font-bold text-orange-900 flex items-center gap-2">
                                    <AlertTriangle size={16} /> Acessórios/Kits na Unidade
                                </h3>
                                <p className="text-xs text-orange-800">
                                    Identificamos que há outras partes deste conjunto alocadas no mesmo paciente. Selecione quais estão retornando com este equipamento:
                                </p>
                                <div className="space-y-2">
                                    {kitParts.map(part => (
                                        <label key={part.tag} className="flex items-center gap-3 p-3 bg-white rounded-lg border border-orange-100 cursor-pointer hover:border-orange-300 transition-colors">
                                            <input
                                                type="checkbox"
                                                className="w-5 h-5 text-orange-600 rounded focus:ring-orange-500"
                                                checked={selectedKitTags.has(part.tag)}
                                                onChange={() => handleKitPartToggle(part.tag)}
                                            />
                                            <div className="flex-1">
                                                <div className="font-bold text-gray-800">{part.tag} - {part.type}</div>
                                                <div className="text-xs text-gray-500">Mod: {part.model || '-'}</div>
                                            </div>
                                        </label>
                                    ))}
                                </div>
                                <div className="mt-3">
                                    <label className="text-xs font-bold text-orange-900 block mb-1">Voltou alguma parte com TAG diferente? (Opcional)</label>
                                    <div className="flex gap-2 items-center relative">
                                        <div className="flex-1">
                                            <SearchDropdown
                                                value={extraTagSearch}
                                                onChange={(val) => {
                                                    const tag = normUpper(val);
                                                    if (tag && !extraTagsToReturn.includes(tag)) {
                                                        setExtraTagsToReturn(prev => [...prev, tag]);
                                                    }
                                                    setExtraTagSearch('');
                                                }}
                                                options={returnOptions.filter(o => !extraTagsToReturn.includes(o.value) && o.value !== found?.tag)}
                                                placeholder="Pesquisar TAG do acessório extra..."
                                                className="w-full text-sm font-mono uppercase"
                                            />
                                        </div>
                                    </div>
                                    {extraTagsToReturn.length > 0 && (
                                        <div className="flex flex-wrap gap-2 mt-2">
                                            {extraTagsToReturn.map(tag => (
                                                <div key={tag} className="flex items-center gap-1 bg-orange-100 text-orange-800 text-xs px-2 py-1 rounded-md font-bold border border-orange-200">
                                                    {tag}
                                                    <button onClick={() => setExtraTagsToReturn(prev => prev.filter(t => t !== tag))} className="text-orange-500 hover:text-orange-900 ml-1">
                                                        <X size={14} />
                                                    </button>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                    <p className="text-[10px] text-orange-700 mt-1">Se não marcar as TAGs acima, elas continuarão constando no setor.</p>
                                </div>
                            </div>
                        )}

                        <div className="bg-blue-50 border border-blue-100 rounded-xl p-4">
                            <p className="text-sm font-bold text-blue-900 mb-2">Retornou com todos os acessórios?</p>
                            <div className="flex gap-3">
                                <button
                                    onClick={() => setReturnedAllAccessories(true)}
                                    className={`flex-1 h-[44px] rounded-xl border font-bold ${returnedAllAccessories
                                        ? 'bg-blue-600 text-white border-blue-600'
                                        : 'bg-white text-blue-700 border-blue-200'
                                        }`}
                                >
                                    SIM
                                </button>

                                <button
                                    onClick={() => setReturnedAllAccessories(false)}
                                    className={`flex-1 h-[44px] rounded-xl border font-bold ${!returnedAllAccessories
                                        ? 'bg-blue-600 text-white border-blue-600'
                                        : 'bg-white text-blue-700 border-blue-200'
                                        }`}
                                >
                                    NÃO
                                </button>
                            </div>
                        </div>
                        <div className="text-center">
                            <h3 className="text-lg font-bold text-gray-800 mb-4">O equipamento apresentou defeito?</h3>
                            <div className="flex gap-4 justify-center">
                                <button onClick={() => setIsDefective(false)} className={`flex-1 p-4 rounded-xl border-2
                                    transition-all ${!isDefective ? 'border-green-500 bg-green-50 text-green-700' :
                                        'border-gray-200'}`}>
                                    <CheckCircle className="mx-auto mb-2" /> NÃO <br /><span
                                        className="text-xs font-normal">Vai para Higienização</span>
                                </button>
                                <button onClick={() => setIsDefective(true)} className={`flex-1 p-4 rounded-xl border-2
                                    transition-all ${isDefective ? 'border-red-500 bg-red-50 text-red-700' :
                                        'border-gray-200'}`}>
                                    <AlertTriangle className="mx-auto mb-2" /> SIM <br /><span
                                        className="text-xs font-normal">Vai para Manutenção</span>
                                </button>
                            </div>
                        </div>
                        {isDefective && (
                            <div className="space-y-3 animate-fade-in">
                                <div><label className="label">Descrição do Defeito *</label><textarea className="input"
                                    rows="3" value={defectDesc}
                                    onChange={e => setDefectDesc(e.target.value)} placeholder="Descreva o problema..." /></div>
                                <div className="bg-red-50 border border-red-100 rounded-xl p-4 space-y-4">
                                    <div>
                                        <p className="text-sm font-bold text-red-900 mb-2">Unidade foi notificada?</p>
                                        <div className="flex gap-3 mb-3">
                                            <button onClick={() => setUnitNotified(true)} className={`flex-1 h-[44px] rounded-xl border font-bold ${unitNotified ? 'bg-red-600 text-white border-red-600' : 'bg-white text-red-700 border-red-200'}`}>SIM</button>
                                            <button onClick={() => setUnitNotified(false)} className={`flex-1 h-[44px] rounded-xl border font-bold ${!unitNotified ? 'bg-red-600 text-white border-red-600' : 'bg-white text-red-700 border-red-200'}`}>NÃO</button>
                                        </div>
                                        <div className="animate-fade-in"><label className="label text-red-800">Nº da Notificação (Opcional)</label><input className="input border-red-300" value={notificationNumber} onChange={e => setNotificationNumber(e.target.value)} placeholder="Ex: NOT-2023-001" /></div>
                                    </div>
                                    <hr className="border-red-200" />
                                    <div>
                                        <p className="text-sm font-bold text-red-900 mb-2">Houve dano ao paciente?</p>
                                        <div className="flex gap-3">
                                            <button onClick={() => setPatientDamage(true)} className={`flex-1 h-[44px] rounded-xl border font-bold ${patientDamage ? 'bg-red-600 text-white border-red-600' : 'bg-white text-red-700 border-red-200'}`}>SIM</button>
                                            <button onClick={() => setPatientDamage(false)} className={`flex-1 h-[44px] rounded-xl border font-bold ${!patientDamage ? 'bg-red-600 text-white border-red-600' : 'bg-white text-red-700 border-red-200'}`}>NÃO</button>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        )}
                        <div className="flex gap-3 pt-4">
                            <button onClick={() => setStep(1)} className="flex-1 py-3 text-gray-500 font-medium">Voltar</button>
                            <button onClick={confirm} disabled={isSubmitting} className="flex-[2] h-[44px] rounded-xl bg-gray-900 text-white font-bold hover:bg-black flex items-center justify-center disabled:opacity-60 disabled:cursor-not-allowed">{isSubmitting ? 'CONFIRMANDO...' : 'CONFIRMAR CHECK-IN'}</button>
                        </div>
                    </div>
                )
                }
            </div >
        </div >
    );
};

export default ReturnView;
