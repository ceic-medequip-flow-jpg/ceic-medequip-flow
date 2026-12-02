import { useState, useMemo, useEffect } from 'react';
import { Package, AlertTriangle, ArrowUpRight, PlusCircle, X } from 'lucide-react';
import { normUpper, getEquipmentAliases, isTevCompressorType, sameText } from '../../utils/helpers';
import { CHECKLIST_OPTIONS, TEV_INDICATIONS } from '../../constants/catalog';
import { SearchDropdown } from '../../components/SharedUI';

export const NewRequestForm = ({ onCreateRequest, showNotification, sectorSelo, onBack, adminProfile, equipmentCatalog, ventilatoryCatalog, generalCatalog, fullCatalog, userProfile }) => {
    const [equipmentList, setEquipmentList] = useState([]);
    const [category, setCategory] = useState('');
    const [subType, setSubType] = useState('');
    const [selectedItem, setSelectedItem] = useState('');
    const [accessoryItem, setAccessoryItem] = useState('');
    const [requesterName, setRequesterName] = useState(adminProfile ? adminProfile.name : '');
    const [requesterBadge, setRequesterBadge] = useState(adminProfile ? adminProfile.badge : '');
    const [ramal, setRamal] = useState(adminProfile ? 'Admin' : '');
    const [isEmergency, setIsEmergency] = useState(false);
    const [patientMV, setPatientMV] = useState('');
    const [patientName, setPatientName] = useState('');
    const [patientBed, setPatientBed] = useState('');
    const [checklistModel, setChecklistModel] = useState('');
    const [selectedUltrasoundAccessories, setSelectedUltrasoundAccessories] = useState([]);
    const [selectedVentAccessories, setSelectedVentAccessories] = useState([]);
    const [ventOtherAccessory, setVentOtherAccessory] = useState('');
    const [ventObservation, setVentObservation] = useState('');
    const [highFlowCategory, setHighFlowCategory] = useState('Circuito Adulto');
    const [selectedHighFlowItems, setSelectedHighFlowItems] = useState([]);
    const [selectedMonitorAccessories, setSelectedMonitorAccessories] = useState([]);
    const [selectedTransportMonitorAccessories, setSelectedTransportMonitorAccessories] = useState([]);
    const [destinyUnitBed, setDestinyUnitBed] = useState('');
    const [tevScoreType, setTevScoreType] = useState('');
    const [tevScoreValue, setTevScoreValue] = useState('');
    const [patientType, setPatientType] = useState('');
    const [tevIndications, setTevIndications] = useState([]);

    const dynamicCategoryOptions = useMemo(() => {
        const categories = new Set();
        (fullCatalog || []).forEach(item => {
            if (item?.categoria) categories.add(item.categoria);
        });
        return Array.from(categories).sort().map(cat => ({
            value: cat, label: cat
        }));
    }, [fullCatalog]);

    const dynamicEquipmentOptions = useMemo(() => {
        const seen = new Set();
        const sourceCatalog = fullCatalog || [];
        const options = sourceCatalog
            .filter(item => normUpper(item?.categoria) === normUpper(category))
            .map(item => item?.nome_oficial)
            .filter(label => {
                if (!label || seen.has(label)) return false;
                seen.add(label);
                return true;
            })
            .sort()
            .map(label => ({ value: label, label, aliases: getEquipmentAliases(label) }));

        if (normUpper(category).includes('VENTILATORIA')) {
            options.push({ value: 'Backup - Ventilador Mecânico Invasivo', label: 'Backup - Ventilador Mecânico Invasivo', aliases: [] });
        }
        return options;
    }, [fullCatalog, category]);

    const selectedChecklistOptions = useMemo(() => {
        const entry = Object.entries(CHECKLIST_OPTIONS).find(([key]) => normUpper(key) === normUpper(selectedItem));
        return entry ? entry[1] : [];
    }, [selectedItem]);

    const currentTevPriorityLevel = useMemo(() => {
        let level = 4;
        const scoreNum = parseInt(tevScoreValue, 10);
        const hasIndication = (keyword) => tevIndications.some(i => normUpper(i).includes(normUpper(keyword)));

        if (patientType === 'Perioperatório' && (hasIndication('Neurocirurgia') || hasIndication('Politrauma'))) {
            level = 1;
        } else if (patientType === 'Obstétrica' && (hasIndication('Cirurgia fetal') || hasIndication('duração > 2 horas') || hasIndication('risco de perda sanguínea') || hasIndication('Instabilidade hemodinâmica'))) {
            level = 1;
        } else if (patientType === 'Obstétrica' && hasIndication('Gestação Múltipla')) {
            level = 2;
        } else if ((patientType === 'Clínico' || patientType === 'Cirúrgico' || patientType === 'Perioperatório') && ((tevScoreType === 'Caprini' && scoreNum >= 4) || (tevScoreType === 'Pádua' && scoreNum === 4))) {
            level = 2;
        } else if (patientType === 'Obstétrica' && scoreNum === 3) {
            level = 2;
        } else if (patientType === 'Obstétrica' && scoreNum === 2) {
            level = 3;
        }
        return level;
    }, [tevScoreValue, patientType, tevIndications, tevScoreType]);

    useEffect(() => {
        if (isTevCompressorType(selectedItem) && currentTevPriorityLevel !== 1 && isEmergency) {
            setIsEmergency(false);
        }
    }, [selectedItem, currentTevPriorityLevel, isEmergency]);

    const MONITOR_ACCESSORIES = ["Manguito Adulto", "Manguito Extra Grande", "Manguito Infantil", "Cabo ECG", "Oxímetro Adulto", "Oxímetro Infantil"];
    const TRANSPORT_MONITOR_OPTIONS = ["Apenas Monitor", "Módulo completo (ECG, Oxímetro e manguito Adulto)", "Manguito Extra Grande", "Manguito infantil"];

    const isBackupMode = (normUpper(subType).includes('BACKUP') || equipmentList.some(eq => normUpper(eq.equipmentType).includes('BACKUP')));

    useEffect(() => {
        if (isBackupMode) {
            setPatientName('BACKUP');
            setPatientMV('99999999');
            setPatientBed('99');
        }
    }, [isBackupMode]);

    const handleMVChange = (e) => {
        const val = e.target.value.replace(/\D/g, '');
        setPatientMV(val);
    };

    const handleCategoryChange = (newCat) => {
        setCategory(newCat); setSubType(''); setSelectedItem(''); setAccessoryItem(''); setHighFlowCategory('Circuito Adulto'); setSelectedHighFlowItems([]); setSelectedVentAccessories([]); setSelectedMonitorAccessories([]); setVentObservation(''); setVentOtherAccessory('');
        setSelectedTransportMonitorAccessories([]); setSelectedUltrasoundAccessories([]);
        setChecklistModel(''); setDestinyUnitBed('');
        setTevScoreType(''); setTevScoreValue(''); setPatientType(''); setTevIndications([]);
    };

    const toggleHighFlowItem = (item) => { setSelectedHighFlowItems(prev => prev.includes(item) ? prev.filter(i => i !== item) : [...prev, item]); };
    const toggleVentAccessory = (item) => { setSelectedVentAccessories(prev => prev.includes(item) ? prev.filter(i => i !== item) : [...prev, item]); };
    const toggleMonitorAccessory = (item) => { setSelectedMonitorAccessories(prev => prev.includes(item) ? prev.filter(i => i !== item) : [...prev, item]); };
    const toggleTransportMonitorAccessory = (item) => { setSelectedTransportMonitorAccessories(prev => prev.includes(item) ? prev.filter(i => i !== item) : [...prev, item]); };
    const toggleUltrasoundAccessory = (item) => { setSelectedUltrasoundAccessories(prev => prev.includes(item) ? prev.filter(i => i !== item) : [...prev, item]); };

    const getEquipmentPayload = () => {
        if (!category) { showNotification('error', 'Selecione a categoria do equipamento.'); return null; }
        if (category === 'GERAIS' && !selectedItem) {
            showNotification('error', 'Selecione o equipamento desejado.');
            return null;
        }
        if (category === 'VENTILATORIA' && !subType) {
            showNotification('error', 'Selecione o tipo de ventilação.');
            return null;
        }

        let finalEquip = ''; let finalDetails = ''; let requestTevPriority = null; let requestTevGroup = null;

        if (category && !normUpper(category).includes('VENTILATORIA') && !normUpper(category).includes('TRANSPORTE')) {
            const norm = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toUpperCase();

            finalEquip = String(selectedItem || '').trim().toUpperCase();

            if (norm(selectedItem).includes('MONITOR MULTIPARAMETRICO')) {
                if (selectedMonitorAccessories.length > 0) finalDetails = `Acessórios: ${selectedMonitorAccessories.join(', ')}`;
            } else if (norm(selectedItem).includes('MONITOR DE TRANSPORTE')) {
                if (selectedTransportMonitorAccessories.length > 0) finalDetails = `Configuração: ${selectedTransportMonitorAccessories.join(', ')}`;
                else { showNotification('error', 'Selecione os acessórios do Monitor de Transporte.'); return null; }
            } else if (norm(selectedItem).includes('ULTRASSOM') || norm(selectedItem).includes('USG')) {
                if (selectedUltrasoundAccessories.length > 0) finalDetails = `Itens: ${selectedUltrasoundAccessories.join(', ')}`;
            } else {
                let extras = [];
                if (checklistModel) extras.push(`Modelo/Kit: ${checklistModel}`);
                if (accessoryItem) extras.push(`Acessórios Gerais: ${accessoryItem}`);

                if (isTevCompressorType(selectedItem)) {
                    if (!patientType) { showNotification('error', 'Preencha o Tipo de Paciente.'); return null; }
                    if (!tevScoreValue) { showNotification('error', 'Preencha o valor do Score TEV.'); return null; }

                    const scoreNum = parseInt(tevScoreValue, 10);
                    let tevPriorityLevel = 4;

                    if (tevScoreType === 'Caprini' && (scoreNum < 1 || scoreNum > 5)) { showNotification('error', 'Score Caprini inválido (deve ser entre 1 e 5).'); return null; }
                    if (tevScoreType === 'Pádua' && (scoreNum < 1 || scoreNum > 4)) { showNotification('error', 'Score Pádua inválido (deve ser entre 1 e 4).'); return null; }
                    if (tevScoreType === 'Obst.' && (scoreNum < 1 || scoreNum > 3)) { showNotification('error', 'Score Obstétrico inválido (deve ser entre 1 e 3).'); return null; }

                    const hasIndication = (keyword) => tevIndications.some(i => normUpper(i).includes(normUpper(keyword)));

                    if (patientType === 'Perioperatório' && (hasIndication('Neurocirurgia') || hasIndication('Politrauma'))) {
                        tevPriorityLevel = 1;
                    } else if (patientType === 'Obstétrica' && (hasIndication('Cirurgia fetal') || hasIndication('duração > 2 horas') || hasIndication('risco de perda sanguínea') || hasIndication('Instabilidade hemodinâmica'))) {
                        tevPriorityLevel = 1;
                    } else if (patientType === 'Obstétrica' && hasIndication('Gestação Múltipla')) {
                        tevPriorityLevel = 2;
                    } else if ((patientType === 'Clínico' || patientType === 'Cirúrgico' || patientType === 'Perioperatório') && ((tevScoreType === 'Caprini' && scoreNum >= 4) || (tevScoreType === 'Pádua' && scoreNum === 4))) {
                        tevPriorityLevel = 2;
                    } else if (patientType === 'Obstétrica' && scoreNum === 3) {
                        tevPriorityLevel = 2;
                    } else if (patientType === 'Obstétrica' && scoreNum === 2) {
                        tevPriorityLevel = 3;
                    }

                    requestTevGroup = patientType;
                    requestTevPriority = tevPriorityLevel;

                    extras.push(`Paciente: ${patientType}`);
                    extras.push(`Score TEV: ${tevScoreType} (${tevScoreValue})`);
                    if (tevIndications.length > 0) {
                        extras.push(`Indicações: ${tevIndications.join(', ')}`);
                    }
                    if (sameText(sectorSelo, 'Centro Cirúrgico') && destinyUnitBed) {
                        extras.push(`Destino: ${destinyUnitBed}`);
                    }
                } if (extras.length > 0) finalDetails = extras.join(' - ');
            }
        } else if (category && normUpper(category).includes('VENTILATORIA')) {
            const norm = (s) => String(s ?? '')
                .normalize('NFD')
                .replace(/[\u0300-\u036f]/g, '')
                .trim()
                .toUpperCase();

            const selectedCatItem = (ventilatoryCatalog || []).find(i => norm(i.nome_oficial) === norm(subType));
            let catalogo_id = selectedCatItem?.id || null;
            finalEquip = String(subType || '').trim().toUpperCase();

            const isAccessoryOnly = norm(subType) === 'APENAS ACESSORIOS';
            if (isAccessoryOnly && !accessoryItem) {
                showNotification('error', 'Selecione para qual equipamento deseja os acessórios.');
                return null;
            }

            const activeTypeForAccessories = isAccessoryOnly ? norm(accessoryItem) : norm(subType);
            const ventTypeConfig = equipmentCatalog.VENTILATORIA.types[activeTypeForAccessories];
            const hasAccessories = ventTypeConfig && ventTypeConfig.accessories && ventTypeConfig.accessories.length > 0;

            if (hasAccessories) {
                if (selectedVentAccessories.length === 0) {
                    showNotification('error', 'Selecione pelo menos um acessório ou circuito.');
                    return null;
                }
                const formattedAccessories = selectedVentAccessories.map(a => a === 'Outros' ? (ventOtherAccessory ? `Outros (${ventOtherAccessory.trim()})` : 'Outros') : a);
                finalDetails = `Itens/Acessórios: ${formattedAccessories.join(', ')}`;
                if (isAccessoryOnly) {
                    finalDetails = `Para ${accessoryItem} - ` + finalDetails;
                }
                if (ventObservation && ventObservation.trim() !== '') {
                    finalDetails += ` | Obs: ${ventObservation.trim()}`;
                }
            }
        }

        const allAccessories = []; if (finalDetails) allAccessories.push(finalDetails);

        return {
            equipmentType: String(finalEquip).trim().toUpperCase(), accessories: allAccessories, tevPriority: requestTevPriority, tevGroup: requestTevGroup,
            destinyUnitBed: destinyUnitBed
        };
    };

    const getSurgicalBlock = () => {
        const login = String(userProfile?.login || '').toUpperCase();
        const sector = String(sectorSelo || '').toUpperCase();

        if (login.includes('BLOCO1') || sector.includes('BLOCO1')) return 'CC_BLOCO1';
        if (login.includes('BLOCO2') || sector.includes('BLOCO2')) return 'CC_BLOCO2';
        if (login.includes('BLOCO3') || sector.includes('BLOCO3')) return 'CC_BLOCO3';
        if (login.includes('BLOCO4') || sector.includes('BLOCO4')) return 'CC_BLOCO4';
        if (login === '10B1' || sector === '10B1' || login.includes('PS') || sector.includes('PS') || login.includes('PRONTO SOCORRO') || sector.includes('PRONTO SOCORRO')) return '10B1';

        if (sector.includes('CIRURG') || sector.includes('CENTRO CIRÚRGICO')) return 'ANY_CC';
        return null;
    };

    const handleAddAnother = (e) => {
        e.preventDefault();
        if (!requesterBadge.trim() || !patientMV.trim() || !patientName.trim() || !patientBed.trim()) {
            showNotification('error', 'Preencha os dados básicos do paciente primeiro.'); return;
        }

        const loginOrSector = getSurgicalBlock();

        if (loginOrSector) {
            const pBedNum = parseInt(patientBed, 10);
            let isValid = true;
            if (loginOrSector === 'CC_BLOCO1' && (pBedNum < 1 || pBedNum > 10)) isValid = false;
            else if (loginOrSector === 'CC_BLOCO2' && (pBedNum < 11 || pBedNum > 20)) isValid = false;
            else if (loginOrSector === 'CC_BLOCO3' && ![24, 25, 29, 30].includes(pBedNum)) isValid = false;
            else if (loginOrSector === '10B1' && ![21, 22, 23, 26, 27, 28].includes(pBedNum)) isValid = false;
            else if (loginOrSector === 'CC_BLOCO4' && ![31, 32, 33, 34].includes(pBedNum)) isValid = false;

            if (!isValid) {
                showNotification('error', 'Essa sala não pertence ao bloco cirúrgico selecionado.');
                return;
            }
        }

        const equipData = getEquipmentPayload();
        if (!equipData) return;
        setEquipmentList(prev => [...prev, equipData]);
        showNotification('success', 'Equipamento salvo! Pode adicionar o próximo abaixo.');
        handleCategoryChange('');
    };

    const handleSubmitAll = (e) => {
        e.preventDefault();
        if (!requesterBadge.trim() || !patientMV.trim() || !patientName.trim() || !patientBed.trim()) {
            showNotification('error', 'Preencha os dados do paciente.'); return;
        }

        const loginOrSector = getSurgicalBlock();

        if (loginOrSector) {
            const pBedNum = parseInt(patientBed, 10);
            let isValid = true;
            if (loginOrSector === 'CC_BLOCO1' && (pBedNum < 1 || pBedNum > 10)) isValid = false;
            else if (loginOrSector === 'CC_BLOCO2' && (pBedNum < 11 || pBedNum > 20)) isValid = false;
            else if (loginOrSector === 'CC_BLOCO3' && ![24, 25, 29, 30].includes(pBedNum)) isValid = false;
            else if (loginOrSector === '10B1' && ![21, 22, 23, 26, 27, 28].includes(pBedNum)) isValid = false;
            else if (loginOrSector === 'CC_BLOCO4' && ![31, 32, 33, 34].includes(pBedNum)) isValid = false;

            if (!isValid) {
                showNotification('error', 'Essa sala não pertence ao bloco cirúrgico selecionado.');
                return;
            }
        }

        const finalCart = [...equipmentList];
        if (category) {
            const currentEquip = getEquipmentPayload();
            if (!currentEquip) return;
            finalCart.push(currentEquip);
        }
        if (finalCart.length === 0) { showNotification('error', 'Adicione pelo menos um equipamento à solicitação.'); return; }

        finalCart.forEach(item => {
            onCreateRequest({
                ...item, patientName, patientMV, patientBed, requesterName, requesterBadge, extension:
                    ramal, sector: sectorSelo, isUrgent: isEmergency, kind: 'equipment_request'
            });
        });

        setEquipmentList([]); setIsEmergency(false); setPatientName(''); setPatientMV(''); setPatientBed('');
        handleCategoryChange('');
    };

    const removeEquipmentFromList = (index) => setEquipmentList(prev => prev.filter((_, i) => i !== index));

    const isCatVentilatoria = Boolean(category && normUpper(category).includes('VENTILATORIA'));
    const isCatGerais = Boolean(category && !isCatVentilatoria && !normUpper(category).includes('TRANSPORTE'));
    const isCurrentFormInvalid = !category || (isCatGerais && !selectedItem) || (isCatVentilatoria && !subType);

    return (
        <div
            className="bg-white p-4 sm:p-6 lg:p-8 rounded-2xl shadow-sm border border-gray-100 w-full max-w-screen-xl mx-auto animate-fade-in relative">
            <div className="flex items-center justify-between mb-6 pb-4 border-b border-gray-100">
                <div className="flex items-center gap-3">
                    <div className="p-2 bg-blue-100 rounded-lg text-blue-600">
                        <PlusCircle size={24} />
                    </div>
                    <div>
                        <h2 className="text-xl font-bold text-gray-800">Nova Solicitação</h2>
                    </div>
                </div>
            </div>

            <form onSubmit={handleSubmitAll} className="space-y-6" data-testid="request-form">
                <div
                    className="grid grid-cols-1 md:grid-cols-2 gap-6 bg-gray-50 p-4 rounded-xl border border-gray-200">
                    <div><label className="text-xs font-bold text-gray-500 uppercase">Setor</label>
                        <div data-testid="request-sector" className="text-2xl font-bold text-blue-600">{sectorSelo}</div>
                    </div>
                    <div className="flex items-center"><label
                        className="flex items-center space-x-3 cursor-pointer"><input type="checkbox"
                            data-testid="request-urgent" checked={isEmergency} onChange={(e) => setIsEmergency(e.target.checked)}
                            disabled={isTevCompressorType(selectedItem) && currentTevPriorityLevel !== 1}
                            className="w-5 h-5 text-red-600 rounded disabled:opacity-50 disabled:cursor-not-allowed" /><span className={`font-bold ${isEmergency
                                ? 'text-red-600' : 'text-gray-700'} ${isTevCompressorType(selectedItem) && currentTevPriorityLevel !== 1 ? 'opacity-50' : ''}`}>Pedido Emergencial?</span></label></div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    <div className="md:col-span-1"><label className="label">Nome Solicitante *</label><input
                        data-testid="request-requester-name" required type="text" className="input" value={requesterName} onChange={e =>
                            setRequesterName(e.target.value)} /></div>
                    <div><label className="label">Matrícula *</label><input data-testid="request-requester-badge" required type="text" className="input"
                        value={requesterBadge} onChange={e => setRequesterBadge(e.target.value.replace(/\D/g, ''))} placeholder="Ex: 12345" /></div>
                    <div><label className="label">Ramal *</label><input data-testid="request-extension" required type="text" className="input"
                        value={ramal} onChange={e => setRamal(e.target.value.replace(/\D/g, ''))} placeholder="Ex: 8000" /></div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    <div><label className="label">Registro MV*</label><input data-testid="request-patient-mv" required type="text" className="input" disabled={isBackupMode}
                        value={patientMV} onChange={handleMVChange} placeholder="Ex: 458512" /></div>
                    <div><label className="label">Nome do Paciente *</label><input data-testid="request-patient-name" required type="text" disabled={isBackupMode}
                        className="input" value={patientName} onChange={e => setPatientName(e.target.value)} />
                    </div>
                    <div><label className="label">{getSurgicalBlock() ? 'Sala do procedimento *' : 'Leito do Paciente *'}</label><input data-testid="request-patient-bed" required type="text" disabled={isBackupMode}
                        className="input font-bold" value={patientBed} onChange={e =>
                            setPatientBed(e.target.value.replace(/\D/g, '').substring(0, 2))} placeholder={getSurgicalBlock() ? 'Ex: Sala 05' : 'Ex: Leito 05'}
                        maxLength="2" /></div>
                </div>
                <hr className="border-gray-100" />

                {equipmentList.length > 0 && (
                    <div className="bg-blue-50/50 p-4 rounded-xl border border-blue-200 mb-6 animate-fade-in">
                        <h4 className="font-bold text-blue-800 mb-3 flex items-center gap-2">
                            <Package size={18} /> Equipamentos Adicionados ({equipmentList.length})
                        </h4>
                        <ul className="space-y-2">
                            {equipmentList.map((eq, idx) => (
                                <li key={idx}
                                    className="flex items-center justify-between bg-white p-3 rounded-lg border border-blue-100 text-sm shadow-sm">
                                    <div className="flex-1"><span
                                        className="font-bold text-gray-800">{eq.equipmentType}</span>{eq.accessories &&
                                            eq.accessories.length > 0 && <p className="text-gray-500 mt-1">
                                                {eq.accessories.join(' | ')}</p>}</div>
                                    <button type="button" onClick={() => removeEquipmentFromList(idx)}
                                        className="text-red-500 hover:bg-red-50 p-2 rounded-lg transition-colors ml-4"
                                        title="Remover Item">
                                        <X size={18} />
                                    </button>
                                </li>
                            ))}
                        </ul>
                    </div>
                )}

                <div data-testid="request-equipment-type">
                    <label className="label text-lg text-blue-800 font-bold">Categoria do Equipamento</label>
                    <SearchDropdown value={category} onChange={handleCategoryChange}
                        options={dynamicCategoryOptions} placeholder="Selecione a categoria..." className="border-blue-200 bg-white h-[50px] text-lg font-medium" />
                </div>

                {category && normUpper(category).includes('VENTILATORIA') && (() => {
                    const norm = (s) => String(s ?? '')
                        .normalize('NFD')
                        .replace(/[\u0300-\u036f]/g, '')
                        .trim()
                        .toUpperCase();

                    const optionsDropdown = (ventilatoryCatalog || []).map(item => ({ value: item.nome_oficial, label: item.nome_oficial }));
                    optionsDropdown.push({ value: 'APENAS ACESSÓRIOS', label: 'Apenas Acessórios (Avulsos)' });
                    optionsDropdown.push({ value: 'Backup - Ventilador Mecânico Invasivo', label: 'Backup - Ventilador Mecânico Invasivo' });

                    const isAccessoryOnly = norm(subType) === 'APENAS ACESSORIOS';
                    // Se for apenas acessórios, buscamos a config baseada na seleção do menu de acessórios, caso contrário, do subType principal
                    const activeTypeForAccessories = isAccessoryOnly ? norm(accessoryItem) : norm(subType);
                    const ventTypeConfig = equipmentCatalog.VENTILATORIA.types[activeTypeForAccessories];
                    const hasAccessories = ventTypeConfig && ventTypeConfig.accessories && ventTypeConfig.accessories.length > 0;

                    const accessoryDeviceOptions = [
                        { value: 'VENTILADOR PULMONAR NAO INVASIVO', label: 'Ventilador Pulmonar Não Invasivo' },
                        { value: 'VENTILADOR PULMONAR INVASIVO', label: 'Ventilador Pulmonar Invasivo' },
                        { value: 'ALTO FLUXO', label: 'Alto fluxo' },
                        { value: 'GERADOR DE FLUXO', label: 'Gerador de fluxo' }
                    ];

                    return (
                        <div className="space-y-4 animate-fade-in">
                            <div className="grid grid-cols-1 gap-4">
                                <div className="relative">
                                    <label className="label">Tipo</label>
                                    <SearchDropdown value={subType} onChange={(val) => {
                                        setSubType(val);
                                        setAccessoryItem(''); setHighFlowCategory('Circuito Adulto');
                                        setSelectedHighFlowItems([]); setSelectedVentAccessories([]); setVentObservation('');
                                    }}
                                        options={optionsDropdown} placeholder="Selecione o tipo..." />
                                </div>

                                {isAccessoryOnly && (
                                    <div className="bg-yellow-50 p-4 rounded-xl border border-yellow-200 animate-fade-in">
                                        <label className="label text-yellow-800 font-bold mb-2">Para qual equipamento você precisa de acessórios?</label>
                                        <SearchDropdown value={accessoryItem} onChange={(val) => {
                                            setAccessoryItem(val);
                                            setSelectedHighFlowItems([]); setSelectedVentAccessories([]); setVentObservation('');
                                        }}
                                            options={accessoryDeviceOptions} placeholder="Selecione o equipamento alvo..." className="bg-white" />
                                    </div>
                                )}

                                {(hasAccessories && (!isAccessoryOnly || accessoryItem)) && (
                                    <div className="bg-blue-50 p-4 rounded-xl border border-blue-100 animate-fade-in">
                                        <label className="label text-blue-800 font-bold mb-3">Selecione os itens desejados:</label>
                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                                            {ventTypeConfig.accessories.map((item) => (
                                                <label key={item} className="flex items-center space-x-3 p-2 bg-white rounded-lg border border-gray-200 cursor-pointer hover:bg-gray-50">
                                                    <input type="checkbox" checked={selectedVentAccessories.includes(item)} onChange={() => toggleVentAccessory(item)} className="w-5 h-5 text-blue-600 rounded focus:ring-blue-500" />
                                                    <span className="text-gray-700 font-medium text-sm">{item}</span>
                                                </label>
                                            ))}
                                        </div>
                                        <p className="text-xs text-blue-600 mt-2 font-bold">Selecionados: {selectedVentAccessories.length > 0 ? selectedVentAccessories.join(', ') : 'Nenhum'}</p>

                                        {activeTypeForAccessories === 'VENTILADOR PULMONAR INVASIVO' && selectedVentAccessories.includes('Outros') && (
                                            <div className="mt-4">
                                                <label className="label text-blue-800 font-bold mb-2">Especifique o outro acessório:</label>
                                                <input
                                                    type="text"
                                                    value={ventOtherAccessory}
                                                    onChange={(e) => setVentOtherAccessory(e.target.value)}
                                                    className="input w-full border-blue-200 focus:border-blue-500 focus:ring-blue-500 text-sm"
                                                    placeholder="Digite o nome do acessório..."
                                                />
                                            </div>
                                        )}
                                        {activeTypeForAccessories === 'VENTILADOR PULMONAR INVASIVO' && selectedVentAccessories.length > 0 && (
                                            <div className="mt-4">
                                                <label className="label text-blue-800 font-bold mb-2">Observações Adicionais (Opcional):</label>
                                                <input
                                                    type="text"
                                                    value={ventObservation}
                                                    onChange={(e) => setVentObservation(e.target.value)}
                                                    className="input w-full border-blue-200 focus:border-blue-500 focus:ring-blue-500 text-sm"
                                                    placeholder="Digite informações adicionais sobre a umidificação..."
                                                />
                                            </div>
                                        )}
                                    </div>
                                )}
                            </div>
                        </div>
                    );
                })()}

                {category && !normUpper(category).includes('VENTILATORIA') && !normUpper(category).includes('TRANSPORTE') && (
                    <div className="animate-fade-in" data-testid="request-equipment-item">
                        <label className="label">Equipamento</label>
                        <SearchDropdown value={selectedItem} onChange={(val) => {
                            setSelectedItem(val);
                            setAccessoryItem(''); setChecklistModel(''); setSelectedMonitorAccessories([]);
                            setSelectedTransportMonitorAccessories([]); setSelectedUltrasoundAccessories([]);
                            setDestinyUnitBed(''); setPatientType(''); setTevIndications([]);
                            setTevScoreType(''); setTevScoreValue('');
                        }}
                            options={dynamicEquipmentOptions} placeholder="Buscar e selecionar equipamento..." />

                        {selectedChecklistOptions.length > 0 && (
                            <div className="mt-3 p-3 bg-blue-50 rounded-lg border border-blue-100 animate-fade-in">
                                <label className="label text-blue-800">Selecione o Modelo/Kit:</label><select
                                    value={checklistModel} onChange={e => setChecklistModel(e.target.value)}
                                    className="input bg-white"><option value="">Selecione...</option>
                                    {selectedChecklistOptions.map(opt => <option key={opt} value={opt}>{opt}
                                    </option>)}</select></div>
                        )}

                        {normUpper(selectedItem) === 'MONITOR MULTIPARAMETRICO' && (
                            <div className="mt-3 bg-blue-50 p-4 rounded-xl border border-blue-100 animate-fade-in">
                                <label className="label text-blue-800 font-bold mb-3">Selecione os Acessórios:</label>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                                    {MONITOR_ACCESSORIES.map((item) => (
                                        <label key={item}
                                            className="flex items-center space-x-3 p-2 bg-white rounded-lg border border-gray-200 cursor-pointer hover:bg-gray-50"><input
                                                type="checkbox" checked={selectedMonitorAccessories.includes(item)}
                                                onChange={() => toggleMonitorAccessory(item)} className="w-5 h-5 text-blue-600 rounded focus:ring-blue-500" /><span
                                                    className="text-gray-700 font-medium text-sm">{item}</span></label>
                                    ))}
                                </div>
                            </div>
                        )}

                        {normUpper(selectedItem) === 'ULTRASSOM' && (
                            <div className="mt-3 bg-blue-50 p-4 rounded-xl border border-blue-100 animate-fade-in">
                                <label className="label text-blue-800 font-bold mb-3">Itens Necessários:</label>
                                <div className="flex flex-col gap-2">
                                    {["Protetor de transdutor", "Gel de contato"].map(item => (
                                        <label key={item}
                                            className="flex items-center space-x-3 p-2 bg-white rounded-lg border border-gray-200 cursor-pointer hover:bg-gray-50"><input
                                                type="checkbox" checked={selectedUltrasoundAccessories.includes(item)}
                                                onChange={() => toggleUltrasoundAccessory(item)} className="w-5 h-5 text-blue-600 rounded focus:ring-blue-500" /><span
                                                    className="text-gray-700 font-medium text-sm">{item}</span></label>
                                    ))}
                                </div>
                                <p className="text-xs text-blue-600 mt-2 font-bold">Selecionados:
                                    {selectedUltrasoundAccessories.length > 0 ? selectedUltrasoundAccessories.join(', ')
                                        : 'Nenhum'}</p>
                            </div>
                        )}

                        {normUpper(selectedItem) === 'MONITOR DE TRANSPORTE' && (
                            <div className="mt-3 bg-purple-50 p-4 rounded-xl border border-purple-100 animate-fade-in">
                                <label className="label text-purple-800 font-bold mb-3">Configuração do Monitor de
                                    Transporte (Patch 21):</label>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                                    {TRANSPORT_MONITOR_OPTIONS.map((item) => (
                                        <label key={item}
                                            className="flex items-center space-x-3 p-2 bg-white rounded-lg border border-gray-200 cursor-pointer hover:bg-gray-50"><input
                                                type="checkbox" checked={selectedTransportMonitorAccessories.includes(item)}
                                                onChange={() => toggleTransportMonitorAccessory(item)} className="w-5 h-5 text-purple-600 rounded focus:ring-purple-500" /><span
                                                    className="text-gray-700 font-medium text-sm">{item}</span></label>
                                    ))}
                                </div>
                            </div>
                        )}

                        {normUpper(selectedItem) === 'SOLICITAR SOMENTE OS ACESSORIOS' && (
                            <div className="mt-3"><label className="label">Qual acessório?</label><select
                                value={accessoryItem} onChange={e => setAccessoryItem(e.target.value)}
                                className="input"><option value="">Selecione...</option>
                                {equipmentCatalog.GERAIS.accessoryItems.map(i => <option key={i} value={i}>{i}</option>
                                )}</select></div>
                        )}

                        {normUpper(selectedItem) === 'COMPRESSOR PARA TERAPIA VASCULAR' && (
                            <div className={`mt-4 p-5 rounded-xl border animate-fade-in shadow-sm
                                ${sameText(sectorSelo, 'Centro Cirúrgico') ? 'bg-red-50 border-red-200'
                                    : 'bg-blue-50 border-blue-200'}`}>
                                <h4 className={`${sameText(sectorSelo, 'Centro Cirúrgico') ? 'text-red-800' : 'text-blue-800'}
                                    font-bold mb-4 flex items-center gap-2`}>
                                    <AlertTriangle size={18} /> Requisitos Específicos: {sameText(sectorSelo, 'Centro Cirúrgico') ? 'Centro Cirúrgico' : 'Compressor para Terapia Vascular'}
                                </h4>
                                <div className="space-y-4">
                                    {sameText(sectorSelo, 'Centro Cirúrgico') && (
                                        <div><label className="label text-red-900">Unidade/Leito de destino *</label><input
                                            type="text"
                                            className="input border-red-200 focus:border-red-500 focus:ring-red-500"
                                            value={destinyUnitBed} onChange={e => setDestinyUnitBed(e.target.value)}
                                            placeholder="Ex: UTI 3 - Leito 12" /></div>
                                    )}
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        <div>
                                            <label className="label text-blue-900">Tipo de Paciente *</label>
                                            <select className="input bg-white border-blue-200" value={patientType}
                                                onChange={e => {
                                                    const val = e.target.value;
                                                    setPatientType(val);
                                                    if (val === 'Clínico') setTevScoreType('Pádua');
                                                    else if (val === 'Cirúrgico' || val === 'Perioperatório') setTevScoreType('Caprini');
                                                    else if (val === 'Obstétrica') setTevScoreType('Obst.');
                                                    else setTevScoreType('');
                                                    setTevScoreValue('');
                                                    setTevIndications([]);
                                                }}>
                                                <option value="">Selecione...</option>
                                                <option value="Clínico">Clínico</option>
                                                <option value="Cirúrgico">Cirúrgico</option>
                                                <option value="Perioperatório">Perioperatório (Centro Cirúrgico)</option>
                                                <option value="Obstétrica">Paciente Obstétrica</option>
                                            </select>
                                        </div>

                                        {patientType && (
                                            <div className="animate-fade-in">
                                                <label className="label text-blue-900">Score TEV *</label>
                                                <div className="input bg-blue-100 border-blue-200 text-blue-800 font-bold flex items-center opacity-90 cursor-not-allowed">
                                                    {tevScoreType}
                                                </div>
                                            </div>
                                        )}

                                        {tevScoreType && (
                                            <div className="animate-fade-in md:col-span-2 lg:col-span-1">
                                                <label className="label text-blue-900">Valor do Score ({tevScoreType}) *</label>
                                                <select
                                                    className="input font-bold border-blue-200 focus:border-blue-500 focus:ring-blue-500 text-blue-800 bg-white"
                                                    value={tevScoreValue} onChange={e => setTevScoreValue(e.target.value)}
                                                >
                                                    <option value="" disabled>Selecione...</option>
                                                    {tevScoreType === 'Pádua' && (
                                                        <>
                                                            <option value="1">1</option>
                                                            <option value="2">2</option>
                                                            <option value="3">3</option>
                                                            <option value="4">&ge; 4</option>
                                                        </>
                                                    )}
                                                    {tevScoreType === 'Caprini' && (
                                                        <>
                                                            <option value="1">1</option>
                                                            <option value="2">2</option>
                                                            <option value="3">3</option>
                                                            <option value="4">4</option>
                                                            <option value="5">&ge; 5</option>
                                                        </>
                                                    )}
                                                    {tevScoreType === 'Obst.' && (
                                                        <>
                                                            <option value="1">1</option>
                                                            <option value="2">2</option>
                                                            <option value="3">3</option>
                                                        </>
                                                    )}
                                                </select>
                                            </div>
                                        )}

                                        {patientType && TEV_INDICATIONS[patientType] && (
                                            <div className="md:col-span-2 mt-4 space-y-4 animate-fade-in">
                                                <label className="label text-blue-900">Indicações e Agravantes</label>
                                                <div className="bg-white p-4 rounded-lg border border-blue-100 shadow-sm space-y-3">
                                                    {TEV_INDICATIONS[patientType].flatMap(g => g.items).map(item => (
                                                        <label key={item} className="flex items-start gap-2 cursor-pointer group">
                                                            <input type="checkbox"
                                                                className="mt-1 w-4 h-4 text-blue-600 rounded border-gray-300 focus:ring-blue-500"
                                                                checked={tevIndications.includes(item)}
                                                                onChange={(e) => {
                                                                    if (e.target.checked) {
                                                                        setTevIndications(prev => [...prev, item]);
                                                                    } else {
                                                                        setTevIndications(prev => prev.filter(i => i !== item));
                                                                    }
                                                                }}
                                                            />
                                                            <span className="text-sm text-gray-700 group-hover:text-blue-900 transition-colors">{item}</span>
                                                        </label>
                                                    ))}
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            </div>
                        )}
                    </div>
                )}


                <div className="flex flex-col md:flex-row gap-4 pt-4 border-t border-gray-100">
                    <button data-testid="create-request-button" type="button" onClick={handleAddAnother} disabled={isCurrentFormInvalid}
                        className="flex-1 h-[50px] rounded-xl border-2 border-blue-600 text-blue-600 font-bold hover:bg-blue-50 transition-colors flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed">
                        <PlusCircle size={20} /> Solicitar Outro Equipamento
                    </button>
                    <button data-testid="request-submit" type="submit" disabled={equipmentList.length === 0 && isCurrentFormInvalid}
                        className="flex-1 btn-primary h-[50px] text-lg shadow-lg shadow-blue-200 flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed">Confirmar
                        Solicitação
                        <ArrowUpRight size={20} />
                    </button>
                </div>
            </form>
        </div>
    );
};

export default NewRequestForm;
