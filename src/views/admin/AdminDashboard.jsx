import { useState, useMemo } from 'react';
import { AlertTriangle, Settings, Clock, Search, ChevronDown, ChevronUp, XCircle, BarChart3, Database } from 'lucide-react';
import { normUpper, formatElapsed } from '../../utils/helpers';

export const AdminDashboard = ({ inventory, requests, hideMetrics = false }) => {
    const todayStr = new Date().toISOString().substring(0, 10);
    const [startDate, setStartDate] = useState(`${todayStr}T00:00`);
    const [endDate, setEndDate] = useState(`${todayStr}T23:59`);
    const [appliedStart, setAppliedStart] = useState(`${todayStr}T00:00`);
    const [appliedEnd, setAppliedEnd] = useState(`${todayStr}T23:59`);
    const [isWaitlistAnalysisOpen, setIsWaitlistAnalysisOpen] = useState(false);
    const [isCanceledAnalysisOpen, setIsCanceledAnalysisOpen] = useState(false);
    const [isReturnsAnalysisOpen, setIsReturnsAnalysisOpen] = useState(false);
    const [isApprovedAnalysisOpen, setIsApprovedAnalysisOpen] = useState(false);
    const [isGeraisExpanded, setIsGeraisExpanded] = useState(false);
    const [isVentExpanded, setIsVentExpanded] = useState(false);
    const [isReturnsGeraisExpanded, setIsReturnsGeraisExpanded] = useState(false);
    const [isReturnsVentExpanded, setIsReturnsVentExpanded] = useState(false);

    const activeInventory = (inventory || []).filter(i =>
        i.status !== 'inativo' && i.status !== 'inactive'
    );

    const availableItems = activeInventory.filter(i => i.status === 'available').length;
    const inUseItems = activeInventory.filter(i =>
        ['in_use', 'allocated', 'pickup_requested', 'in_transit', 'awaiting_acceptance'].includes(i.status) ||
        i.transfer_status === 'in_transit' ||
        i.transferStatus === 'in_transit'
    ).length;
    const maintenanceItems = activeInventory.filter(i => i.status === 'maintenance' || i.status === 'preventive').length;
    const cleaningItems = activeInventory.filter(i => i.status === 'cleaning').length;
    const backupItems = activeInventory.filter(i => i.status === 'backup').length;

    const totalItems = availableItems + inUseItems + maintenanceItems + cleaningItems + backupItems;
    const calcPct = (val) => totalItems === 0 ? 0 : Math.round((val / totalItems) * 100);

    const isWithinRange = (timestamp) => {
        if (!timestamp) return false;
        let ts = String(timestamp);
        if (ts.includes(' ') && !ts.includes('T')) {
            ts = ts.replace(' ', 'T');
        }
        const t = new Date(ts).getTime();
        const s = appliedStart ? new Date(appliedStart).getTime() : 0;
        const e = appliedEnd ? new Date(appliedEnd).getTime() : Infinity;
        return !isNaN(t) && t >= s && t <= e;
    }; const filteredRequests = requests.filter(r => isWithinRange(r.timestamp));

    const approvedRequests = filteredRequests.filter(r => ['approved', 'aprovado', 'delivered', 'completed', 'in_transit', 'in_transfer'].includes(r.status) && !normUpper(r.equipmentType || '').includes('TRANSPORTE'));

    const completedReturnsList = filteredRequests.filter(r => ['return_pickup', 'recolhimento'].includes(r.kind) && ['completed', 'concluido'].includes(r.status))
        .sort((a, b) => new Date(b.fulfilledAt || b.timestamp).getTime() - new Date(a.fulfilledAt || a.timestamp).getTime());
    const completedReturns = completedReturnsList.length;

    const returnsGerais = [];
    const returnsVent = [];
    const ventKeywords = ['ALTO FLUXO', 'CASSETE', 'GERADOR DE FLUXO', 'UMIDIFICADOR', 'VENTILADOR', 'VENTILOMETRO', 'MANOVACUOMETRO', 'APENAS ACESSORIOS', 'BACKUP'];

    completedReturnsList.forEach(r => {
        const type = r.equipmentType || '';
        if (ventKeywords.some(vb => normUpper(type).includes(vb))) {
            returnsVent.push(r);
        } else {
            returnsGerais.push(r);
        }
    });

    const listGerais = [];
    const listVent = [];

    approvedRequests.forEach(r => {
        const type = r.equipmentType || '';
        if (ventKeywords.some(vb => normUpper(type).includes(vb))) {
            listVent.push(r);
        } else {
            listGerais.push(r);
        }
    });

    const waitlistHistory = filteredRequests.filter(r => r.waitlistTime !== null);
    const totalWaitlisted = waitlistHistory.length;

    const calculateWaitTime = (req) => {
        if (!req.waitlistTime) return 0;
        const start = new Date(req.waitlistTime).getTime();
        let end;
        if (req.status === 'waitlisted') {
            end = new Date().getTime();
        } else {
            end = req.notificationTime ? new Date(req.notificationTime).getTime() :
                (req.fulfilled_at ? new Date(req.fulfilled_at).getTime() : new Date().getTime());
        }
        return Math.floor(Math.max(0, end - start) / (1000 * 60));
    };

    let totalWaitTimeMins = 0;

    const waitlistDetails = waitlistHistory.map(req => {
        const timeMins = calculateWaitTime(req);
        totalWaitTimeMins += timeMins;

        let waitStatus = 'Aguardando';
        if (['approved', 'aprovado', 'delivered', 'completed', 'in_transit', 'in_transfer'].includes(req.status)) waitStatus = 'Atendido';
        else if (['canceled', 'cancelado', 'cancelled'].includes(req.status)) waitStatus = 'Cancelado';

        return {
            ...req,
            timeMins,
            waitStatus
        };
    }).sort((a, b) => new Date(b.waitlistTime).getTime() - new Date(a.waitlistTime).getTime());

    const waitlistedCompleted = waitlistDetails.filter(r => r.waitStatus === 'Atendido').length;
    const waitlistedCanceled = waitlistDetails.filter(r => r.waitStatus === 'Cancelado').length;
    const waitlistedCurrent = waitlistDetails.filter(r => r.waitStatus === 'Aguardando').length;
    const avgWaitTimeMins = totalWaitlisted > 0 ? Math.round(totalWaitTimeMins / totalWaitlisted) : 0;

    const formatWaitTime = (mins) => {
        if (mins < 60) return `${mins} min`;
        const h = Math.floor(mins / 60);
        const m = mins % 60;
        return `${h}h ${m}m`;
    };

    const canceledRequestsList = filteredRequests.filter(r => ['cancelled', 'canceled', 'cancelado'].includes(r.status))
        .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
    const totalCanceled = canceledRequestsList.length;

    const consolidatedEquipmentData = useMemo(() => {
        const groups = {
            VENTILATORIA: {},
            GERAIS: {}
        };
        (inventory || []).forEach(item => {
            const isVent = ['VENTILADOR PULMONAR', 'GERADOR DE FLUXO', 'OXIDO NITRICO', 'APENAS ACESSORIOS'].some(v => {
                const normType = String(item.type || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toUpperCase();
                return normType.includes(v);
            });
            const groupKey = isVent ? 'VENTILATORIA' : 'GERAIS';

            const type = item.type || 'NÃO ESPECIFICADO';
            const model = item.model || 'NÃO ESPECIFICADO';
            const key = `${type}::${model}`;

            const normStatus = String(item.status || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toUpperCase();
            const normLoc = String(item.location || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toUpperCase();
            const isInactive = normStatus === 'INATIVO' || normStatus === 'INACTIVE' || normLoc.includes('INATIVO');

            if (!groups[groupKey][key]) {
                groups[groupKey][key] = { type, model, ativo: 0, inativo: 0, total: 0 };
            }
            if (isInactive) {
                groups[groupKey][key].inativo += 1;
            } else {
                groups[groupKey][key].ativo += 1;
            }
            groups[groupKey][key].total += 1;
        });

        return {
            vent: Object.values(groups.VENTILATORIA).sort((a, b) => a.type.localeCompare(b.type) || a.model.localeCompare(b.model)),
            gerais: Object.values(groups.GERAIS).sort((a, b) => a.type.localeCompare(b.type) || a.model.localeCompare(b.model))
        };
    }, [inventory]);

    return (
        <div className={`space-y-6 pb-20 animate-fade-in max-w-6xl mx-auto w-full ${hideMetrics ? 'px-0' : ''}`} data-testid="management-dashboard">
            {!hideMetrics && (
                <>
                    <h2 className="text-2xl font-bold text-gray-800 flex items-center gap-2 px-4 md:px-0">
                        <BarChart3 className="text-purple-600" /> Painel Gerencial de Frota
                    </h2>

                    <div className="grid grid-cols-2 md:grid-cols-5 gap-4 px-4 md:px-0">
                        <div className="bg-white p-5 rounded-xl shadow-sm border border-gray-200" data-testid="metrics-card">
                            <p className="text-xs font-bold text-gray-500 uppercase">Total da Frota</p>
                            <p className="text-3xl font-black text-gray-800 mt-1">{totalItems}</p>
                        </div>
                        <div className="bg-white p-5 rounded-xl shadow-sm border-b-4 border-green-500" data-testid="metrics-card">
                            <p className="text-xs font-bold text-gray-500 uppercase">Pronto Uso</p>
                            <div className="flex items-baseline gap-2 mt-1">
                                <p className="text-3xl font-black text-green-600">{availableItems}</p>
                                <span
                                    className="text-sm font-bold text-gray-400">({calcPct(availableItems)}%)</span>
                            </div>
                        </div>
                        <div className="bg-white p-5 rounded-xl shadow-sm border-b-4 border-blue-500">
                            <p className="text-xs font-bold text-gray-500 uppercase">Em Uso Clínico</p>
                            <div className="flex items-baseline gap-2 mt-1">
                                <p className="text-3xl font-black text-blue-600">{inUseItems}</p>
                                <span
                                    className="text-sm font-bold text-gray-400">({calcPct(inUseItems)}%)</span>
                            </div>
                        </div>
                        <div className="bg-white p-5 rounded-xl shadow-sm border-b-4 border-yellow-500">
                            <p className="text-xs font-bold text-gray-500 uppercase">Higienização</p>
                            <div className="flex items-baseline gap-2 mt-1">
                                <p className="text-3xl font-black text-yellow-600">{cleaningItems}</p>
                                <span
                                    className="text-sm font-bold text-gray-400">({calcPct(cleaningItems)}%)</span>
                            </div>
                        </div>
                        <div className="bg-white p-5 rounded-xl shadow-sm border-b-4 border-red-500">
                            <p className="text-xs font-bold text-gray-500 uppercase">Manutenção</p>
                            <div className="flex items-baseline gap-2 mt-1">
                                <p className="text-3xl font-black text-red-600">{maintenanceItems}</p>
                                <span
                                    className="text-sm font-bold text-gray-400">({calcPct(maintenanceItems)}%)</span>
                            </div>
                        </div>
                        <div className="bg-white p-5 rounded-xl shadow-sm border-b-4 border-indigo-500">
                            <p className="text-xs font-bold text-gray-500 uppercase">Backup</p>
                            <div className="flex items-baseline gap-2 mt-1">
                                <p className="text-3xl font-black text-indigo-600">{backupItems}</p>
                                <span
                                    className="text-sm font-bold text-gray-400">({calcPct(backupItems)}%)</span>
                            </div>
                        </div>
                    </div>
                </>
            )}

            <div className={`flex flex-col gap-6 ${hideMetrics ? '' : 'px-4 md:px-0'}`}>
                <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-5">
                    <div
                        className="flex flex-col xl:flex-row xl:items-center justify-between mb-4 gap-4">
                        <h3 className="font-bold text-gray-800 flex items-center gap-2">
                            <Settings size={18} className="text-gray-500" /> Visão Operacional Diária
                        </h3>
                        <div className="flex flex-wrap items-end gap-2 bg-gray-50 p-2 rounded-lg border border-gray-200">
                            <div className="flex flex-col w-full sm:w-auto">
                                <label className="text-[10px] font-bold text-gray-500 uppercase">Início</label>
                                <input type="datetime-local" data-testid="report-filter-start"
                                    className="bg-white border border-gray-300 rounded text-xs px-2 py-1.5 outline-none focus:border-blue-500 w-full"
                                    value={startDate} onChange={e => setStartDate(e.target.value)} />
                            </div>
                            <div className="flex flex-col w-full sm:w-auto">
                                <label className="text-[10px] font-bold text-gray-500 uppercase">Fim</label>
                                <input type="datetime-local" data-testid="report-filter"
                                    className="bg-white border border-gray-300 rounded text-xs px-2 py-1.5 outline-none focus:border-blue-500 w-full"
                                    value={endDate} onChange={e => setEndDate(e.target.value)} />
                            </div>
                            <button
                                onClick={() => { setAppliedStart(startDate); setAppliedEnd(endDate); }}
                                className="w-full sm:w-auto bg-blue-600 hover:bg-blue-700 text-white font-bold py-1.5 px-3 rounded text-xs shadow-sm transition-colors flex items-center justify-center gap-1"
                            >
                                <Search size={14} /> Atualizar
                            </button>
                        </div>
                    </div>
                    <div className="space-y-4">
                        <div className="flex justify-between items-center p-3 bg-gray-50 rounded-lg">
                            <span className="text-gray-600 font-medium">Solicitações Pendentes</span>
                            <span className="font-bold text-blue-600">{filteredRequests.filter(r =>
                                r.status === 'pending').length}</span>
                        </div>

                        <button
                            onClick={() => setIsApprovedAnalysisOpen(!isApprovedAnalysisOpen)}
                            className="w-full flex justify-between items-center p-3 bg-gray-50 rounded-lg border-l-4 border-green-400 hover:bg-green-50 transition-colors focus:outline-none cursor-pointer mt-2"
                        >
                            <span className="text-gray-600 font-medium text-left">Solicitações Atendidas</span>
                            <div className="flex items-center gap-2">
                                <span className="font-bold text-green-600">{approvedRequests.length}</span>
                                {isApprovedAnalysisOpen ? <ChevronUp size={16} className="text-green-400" /> : <ChevronDown size={16} className="text-green-400" />}
                            </div>
                        </button>

                        {isApprovedAnalysisOpen && (
                            <div className="bg-white rounded-xl shadow-sm border border-green-200 overflow-hidden animate-fade-in my-2">
                                <div className="bg-white divide-y divide-gray-50">
                                    <div className="flex flex-col">
                                        <button
                                            onClick={() => setIsGeraisExpanded(!isGeraisExpanded)}
                                            className="flex justify-between items-center py-3 px-4 text-sm hover:bg-gray-50 transition-colors focus:outline-none w-full text-left"
                                        >
                                            <span className="text-gray-600 flex items-center gap-2 font-medium">
                                                <div className="w-2 h-2 rounded-full bg-blue-400"></div>
                                                Equipamentos Gerais
                                            </span>
                                            <div className="flex items-center gap-2">
                                                <span className="font-bold text-gray-800">{listGerais.length}</span>
                                                {isGeraisExpanded ? <ChevronUp size={14} className="text-gray-400" /> : <ChevronDown size={14} className="text-gray-400" />}
                                            </div>
                                        </button>
                                        {isGeraisExpanded && listGerais.length > 0 && (
                                            <div className="bg-gray-50 p-2 text-xs divide-y divide-gray-200 border-t border-gray-100 max-h-60 overflow-y-auto">
                                                {listGerais.map(item => (
                                                    <div key={item.id} className="py-2 px-2 flex flex-col gap-1">
                                                        <div className="flex justify-between">
                                                            <span className="font-bold text-gray-700">{item.equipmentType} {item.equipmentTag ? `(${item.equipmentTag})` : ''}</span>
                                                            <span className="text-gray-500 font-medium">Para: <span className="text-blue-600 font-bold">{item.sector}</span></span>
                                                        </div>
                                                        <div className="flex justify-between text-[10px] text-gray-500">
                                                            <span>Pedido: {new Date(item.timestamp).toLocaleString('pt-BR')}</span>
                                                            <span>Entrega: {item.fulfilledAt ? new Date(item.fulfilledAt).toLocaleString('pt-BR') : 'Pendente'}</span>
                                                        </div>
                                                    </div>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                    <div className="flex flex-col">
                                        <button
                                            onClick={() => setIsVentExpanded(!isVentExpanded)}
                                            className="flex justify-between items-center py-3 px-4 text-sm hover:bg-gray-50 transition-colors focus:outline-none w-full text-left"
                                        >
                                            <span className="text-gray-600 flex items-center gap-2 font-medium">
                                                <div className="w-2 h-2 rounded-full bg-teal-400"></div>
                                                Assistência Ventilatória
                                            </span>
                                            <div className="flex items-center gap-2">
                                                <span className="font-bold text-gray-800">{listVent.length}</span>
                                                {isVentExpanded ? <ChevronUp size={14} className="text-gray-400" /> : <ChevronDown size={14} className="text-gray-400" />}
                                            </div>
                                        </button>
                                        {isVentExpanded && listVent.length > 0 && (
                                            <div className="bg-gray-50 p-2 text-xs divide-y divide-gray-200 border-t border-gray-100 max-h-60 overflow-y-auto">
                                                {listVent.map(item => (
                                                    <div key={item.id} className="py-2 px-2 flex flex-col gap-1">
                                                        <div className="flex justify-between">
                                                            <span className="font-bold text-gray-700">{item.equipmentType} {item.equipmentTag ? `(${item.equipmentTag})` : ''}</span>
                                                            <span className="text-gray-500 font-medium">Para: <span className="text-teal-600 font-bold">{item.sector}</span></span>
                                                        </div>
                                                        <div className="flex justify-between text-[10px] text-gray-500">
                                                            <span>Pedido: {new Date(item.timestamp).toLocaleString('pt-BR')}</span>
                                                            <span>Entrega: {item.fulfilledAt ? new Date(item.fulfilledAt).toLocaleString('pt-BR') : 'Pendente'}</span>
                                                        </div>
                                                    </div>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                </div>
                            </div>
                        )}

                        <button
                            onClick={() => setIsReturnsAnalysisOpen(!isReturnsAnalysisOpen)}
                            className="w-full flex justify-between items-center p-3 bg-gray-50 rounded-lg border-l-4 border-purple-400 hover:bg-purple-50 transition-colors focus:outline-none cursor-pointer mt-2"
                        >
                            <span className="text-gray-600 font-medium text-left">Devoluções Realizadas</span>
                            <div className="flex items-center gap-2">
                                <span className="font-bold text-purple-600">{completedReturns}</span>
                                {isReturnsAnalysisOpen ? <ChevronUp size={16} className="text-purple-400" /> : <ChevronDown size={16} className="text-purple-400" />}
                            </div>
                        </button>

                        {isReturnsAnalysisOpen && (
                            <div className="bg-white rounded-xl shadow-sm border border-purple-200 overflow-hidden animate-fade-in my-2">
                                <div className="bg-white divide-y divide-gray-50">
                                    <div className="flex flex-col">
                                        <button
                                            onClick={() => setIsReturnsGeraisExpanded(!isReturnsGeraisExpanded)}
                                            className="flex justify-between items-center py-3 px-4 text-sm hover:bg-gray-50 transition-colors focus:outline-none w-full text-left"
                                        >
                                            <span className="text-gray-600 flex items-center gap-2 font-medium">
                                                <div className="w-2 h-2 rounded-full bg-blue-400"></div>
                                                Equipamentos Gerais
                                            </span>
                                            <div className="flex items-center gap-2">
                                                <span className="font-bold text-gray-800">{returnsGerais.length}</span>
                                                {isReturnsGeraisExpanded ? <ChevronUp size={14} className="text-gray-400" /> : <ChevronDown size={14} className="text-gray-400" />}
                                            </div>
                                        </button>
                                        {isReturnsGeraisExpanded && returnsGerais.length > 0 && (
                                            <div className="bg-gray-50 p-2 text-xs divide-y divide-gray-200 border-t border-gray-100 max-h-60 overflow-y-auto">
                                                {returnsGerais.map(item => (
                                                    <div key={item.id} className="py-2 px-2 flex flex-col gap-1">
                                                        <div className="flex justify-between">
                                                            <span className="font-bold text-gray-700">{item.equipmentType} {item.equipmentTag ? `(${item.equipmentTag})` : ''}</span>
                                                        </div>
                                                        <div className="flex justify-between text-[10px] text-gray-500">
                                                            <span>De onde veio: <span className="text-purple-700 font-bold">{item.sector}</span></span>
                                                            <span>Devolução: <span className="font-bold">{new Date(item.fulfilledAt || item.timestamp).toLocaleString('pt-BR')}</span></span>
                                                        </div>
                                                    </div>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                    <div className="flex flex-col">
                                        <button
                                            onClick={() => setIsReturnsVentExpanded(!isReturnsVentExpanded)}
                                            className="flex justify-between items-center py-3 px-4 text-sm hover:bg-gray-50 transition-colors focus:outline-none w-full text-left"
                                        >
                                            <span className="text-gray-600 flex items-center gap-2 font-medium">
                                                <div className="w-2 h-2 rounded-full bg-teal-400"></div>
                                                Assistência Ventilatória
                                            </span>
                                            <div className="flex items-center gap-2">
                                                <span className="font-bold text-gray-800">{returnsVent.length}</span>
                                                {isReturnsVentExpanded ? <ChevronUp size={14} className="text-gray-400" /> : <ChevronDown size={14} className="text-gray-400" />}
                                            </div>
                                        </button>
                                        {isReturnsVentExpanded && returnsVent.length > 0 && (
                                            <div className="bg-gray-50 p-2 text-xs divide-y divide-gray-200 border-t border-gray-100 max-h-60 overflow-y-auto">
                                                {returnsVent.map(item => (
                                                    <div key={item.id} className="py-2 px-2 flex flex-col gap-1">
                                                        <div className="flex justify-between">
                                                            <span className="font-bold text-gray-700">{item.equipmentType} {item.equipmentTag ? `(${item.equipmentTag})` : ''}</span>
                                                        </div>
                                                        <div className="flex justify-between text-[10px] text-gray-500">
                                                            <span>De onde veio: <span className="text-purple-700 font-bold">{item.sector}</span></span>
                                                            <span>Devolução: <span className="font-bold">{new Date(item.fulfilledAt || item.timestamp).toLocaleString('pt-BR')}</span></span>
                                                        </div>
                                                    </div>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                </div>
                            </div>
                        )}

                        <button
                            onClick={() => setIsWaitlistAnalysisOpen(!isWaitlistAnalysisOpen)}
                            className="w-full flex justify-between items-center p-3 bg-gray-50 rounded-lg border-l-4 border-orange-400 hover:bg-orange-100 transition-colors focus:outline-none cursor-pointer"
                        >
                            <span className="text-gray-600 font-medium text-left">Equipamentos em Fila de
                                Espera</span>
                            <div className="flex items-center gap-2">
                                <span className="font-bold text-orange-600">{totalWaitlisted}</span>
                                {isWaitlistAnalysisOpen ? <ChevronUp size={16} className="text-orange-400" /> : <ChevronDown size={16} className="text-orange-400" />}
                            </div>
                        </button>

                        {isWaitlistAnalysisOpen && (
                            <div className="bg-white rounded-xl shadow-sm border border-orange-200 overflow-hidden animate-fade-in my-2">
                                <div className="bg-orange-50 p-3 border-b border-orange-100 flex flex-col gap-3">
                                    <h3 className="font-bold text-orange-800 flex items-center gap-2 text-sm">
                                        <Clock size={16} /> Análise da Fila de Espera
                                    </h3>
                                    <div className="flex gap-4 text-xs font-medium justify-between px-2">
                                        <div className="flex flex-col items-center"><span className="text-gray-500 text-[9px] uppercase">Total</span><span className="text-gray-800">{totalWaitlisted}</span></div>
                                        <div className="flex flex-col items-center"><span className="text-orange-600 text-[9px] uppercase">Na Fila Hoje</span><span className="text-orange-700">{waitlistedCurrent}</span></div>
                                        <div className="flex flex-col items-center"><span className="text-green-600 text-[9px] uppercase">Atendidos</span><span className="text-green-700">{waitlistedCompleted}</span></div>
                                        <div className="flex flex-col items-center"><span className="text-orange-600 text-[9px] uppercase">Tempo Médio</span><span className="text-orange-700">{formatWaitTime(avgWaitTimeMins)}</span></div>
                                    </div>
                                </div>

                                <div className="max-h-[500px] overflow-y-auto">
                                    {waitlistDetails.length > 0 ? (
                                        <div className="p-3 space-y-4">
                                            {/* Atualmente na Fila */}
                                            {waitlistDetails.filter(i => i.waitStatus === 'Aguardando').length > 0 && (
                                                <div>
                                                    <h4 className="text-[10px] font-bold text-orange-600 uppercase tracking-widest mb-2 border-b pb-1">Atualmente na Fila</h4>
                                                    <div className="divide-y divide-gray-100 border rounded-lg overflow-hidden">
                                                        {waitlistDetails.filter(i => i.waitStatus === 'Aguardando').map(item => (
                                                            <div key={item.id} className="p-3 flex flex-col hover:bg-gray-50 bg-orange-50/10 gap-2">
                                                                <div className="flex justify-between items-start">
                                                                    <p className="font-bold text-gray-800 text-sm">{item.equipmentType}</p>
                                                                    <span className="text-[9px] px-1.5 py-0.5 rounded font-bold uppercase bg-orange-100 text-orange-700">Aguardando</span>
                                                                </div>
                                                                <p className="text-[11px] text-gray-500">Setor: <span className="font-bold">{item.sector}</span> | Entrada: {new Date(item.waitlistTime).toLocaleString('pt-BR')}</p>
                                                                <p className="text-[11px] text-gray-400">Paciente: <span className="font-medium text-gray-600">{item.patientName}</span> (MV: {item.patient_mv})</p>
                                                                <div className="text-right mt-1">
                                                                    <p className="text-xs font-bold text-gray-700">Tempo Decorrido</p>
                                                                    <p className="text-base font-black text-orange-600 animate-pulse">{formatWaitTime(item.timeMins)}</p>
                                                                </div>
                                                            </div>
                                                        ))}
                                                    </div>
                                                </div>
                                            )}

                                            {/* Histórico (Atendidos / Cancelados) */}
                                            {(waitlistedCompleted > 0 || waitlistedCanceled > 0) && (
                                                <div>
                                                    <h4 className="text-[10px] font-bold text-gray-500 uppercase tracking-widest mb-2 border-b pb-1">Histórico (Atendidos / Cancelados)</h4>
                                                    <div className="divide-y divide-gray-100 border rounded-lg overflow-hidden">
                                                        {waitlistDetails.filter(i => i.waitStatus !== 'Aguardando').map(item => (
                                                            <div key={item.id} className={`p-3 flex flex-col hover:bg-gray-50 gap-2 ${item.waitStatus === 'Cancelado' ? 'opacity-70' : ''}`}>
                                                                <div className="flex justify-between items-start">
                                                                    <p className="font-bold text-gray-800 text-sm">{item.equipmentType}</p>
                                                                    <span className={`text-[9px] px-1.5 py-0.5 rounded font-bold uppercase ${item.waitStatus === 'Atendido' ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'
                                                                        }`}>{item.waitStatus}</span>
                                                                </div>
                                                                <p className="text-[11px] text-gray-500">Setor: <span className="font-bold">{item.sector}</span> | Entrada: {new Date(item.waitlistTime).toLocaleString('pt-BR')}</p>
                                                                <p className="text-[11px] text-gray-400">Paciente: <span className="font-medium text-gray-600">{item.patientName}</span> (MV: {item.patient_mv})</p>
                                                                <div className="text-right mt-1">
                                                                    <p className="text-xs font-bold text-gray-700">Tempo Total</p>
                                                                    <p className={`text-base font-black ${item.waitStatus === 'Atendido' ? 'text-green-600' : 'text-red-600'}`}>{formatWaitTime(item.timeMins)}</p>
                                                                </div>
                                                            </div>
                                                        ))}
                                                    </div>
                                                </div>
                                            )}
                                        </div>
                                    ) : (
                                        <div className="p-6 text-center text-xs text-gray-500">Nenhum registro no período.</div>
                                    )}
                                </div>
                            </div>
                        )}

                        <button
                            onClick={() => setIsCanceledAnalysisOpen(!isCanceledAnalysisOpen)}
                            className="w-full flex justify-between items-center p-3 bg-gray-50 rounded-lg border-l-4 border-red-400 hover:bg-red-50 transition-colors focus:outline-none cursor-pointer mt-2"
                        >
                            <span className="text-gray-600 font-medium text-left">Solicitações Canceladas</span>
                            <div className="flex items-center gap-2">
                                <span className="font-bold text-red-600">{totalCanceled}</span>
                                {isCanceledAnalysisOpen ? <ChevronUp size={16} className="text-red-400" /> : <ChevronDown size={16} className="text-red-400" />}
                            </div>
                        </button>

                        {isCanceledAnalysisOpen && (
                            <div className="bg-white rounded-xl shadow-sm border border-red-200 overflow-hidden animate-fade-in my-2">
                                <div className="bg-red-50 p-3 border-b border-red-100 flex flex-col gap-3">
                                    <h3 className="font-bold text-red-800 flex items-center gap-2 text-sm">
                                        <XCircle size={16} /> Análise de Cancelamentos
                                    </h3>
                                    <div className="flex gap-4 text-xs font-medium justify-between px-2">
                                        <div className="flex flex-col items-center"><span className="text-gray-500 text-[9px] uppercase">Total</span><span className="text-gray-800">{totalCanceled}</span></div>
                                    </div>
                                </div>

                                <div className="max-h-[500px] overflow-y-auto">
                                    {canceledRequestsList.length > 0 ? (
                                        <div className="p-3 space-y-4">
                                            <div className="divide-y divide-gray-100 border rounded-lg overflow-hidden">
                                                {canceledRequestsList.map(item => (
                                                    <div key={item.id} className="p-3 flex flex-col hover:bg-gray-50 gap-2">
                                                        <div className="flex justify-between items-start">
                                                            <p className="font-bold text-gray-800 text-sm">{item.equipmentType}</p>
                                                            <span className={`text-[9px] px-1.5 py-0.5 rounded font-bold uppercase ${item.waitlistTime ? 'bg-orange-100 text-orange-800 border border-orange-200' : 'bg-red-100 text-red-700'}`}>
                                                                {item.waitlistTime ? 'Cancelado Após Fila' : 'Cancelado'}
                                                            </span>
                                                        </div>
                                                        <p className="text-[11px] text-gray-500">Setor: <span className="font-bold">{item.sector}</span> | Solicitado em: {new Date(item.timestamp).toLocaleString('pt-BR')}</p>
                                                        <p className="text-[11px] text-gray-400">Paciente: <span className="font-medium text-gray-600">{item.patientName}</span> (MV: {item.patient_mv})</p>
                                                        <div className="mt-2 bg-red-50 p-2 rounded border border-red-100">
                                                            <p className="text-[10px] font-bold text-red-800 uppercase mb-1">Motivo do Cancelamento:</p>
                                                            <p className="text-xs text-red-700 italic">"{item.cancelReason || 'Sem motivo registrado'}"</p>
                                                            <p className="text-[10px] text-red-500 mt-1 text-right border-t border-red-100/50 pt-1">Cancelado por: <span className="font-bold">{item.cancelName || 'N/A'}</span></p>
                                                        </div>
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                    ) : (
                                        <div className="p-6 text-center text-xs text-gray-500">Nenhum registro no período.</div>
                                    )}
                                </div>
                            </div>
                        )}
                    </div>
                </div>

                <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-5 animate-fade-in" data-testid="consolidated-inventory-card">
                    <h3 className="font-bold text-gray-800 flex items-center gap-2 mb-4">
                        <Database size={18} className="text-gray-500" /> Consolidação de Equipamentos (Estoque Total)
                    </h3>

                    <div className="space-y-6">
                        {/* Assistência Ventilatória */}
                        <div>
                            <h4 className="text-sm font-bold text-teal-700 uppercase tracking-wider mb-3 flex items-center gap-2 border-b border-teal-100 pb-2">
                                <div className="w-2 h-2 rounded-full bg-teal-400"></div>
                                Assistência Ventilatória
                            </h4>
                            <div className="overflow-x-auto border border-gray-200 rounded-lg max-h-[400px] overflow-y-auto custom-scrollbar">
                                <table className="w-full text-left text-sm text-gray-600">
                                    <thead className="bg-gray-50 text-gray-500 text-[10px] uppercase sticky top-0 shadow-sm z-10">
                                        <tr>
                                            <th className="px-4 py-3 font-bold bg-gray-50">Tipo</th>
                                            <th className="px-4 py-3 font-bold bg-gray-50">Modelo</th>
                                            <th className="px-4 py-3 font-bold text-center bg-gray-50 text-green-600">Ativo</th>
                                            <th className="px-4 py-3 font-bold text-center bg-gray-50 text-red-500">Inativo</th>
                                            <th className="px-4 py-3 font-bold text-center bg-gray-100 text-gray-800">Total Geral</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-gray-100">
                                        {consolidatedEquipmentData.vent.length > 0 ? consolidatedEquipmentData.vent.map((item, idx) => (
                                            <tr key={idx} className="hover:bg-gray-50 transition-colors">
                                                <td className="px-4 py-2 font-medium">{item.type}</td>
                                                <td className="px-4 py-2">{item.model}</td>
                                                <td className="px-4 py-2 text-center text-green-600 font-bold">{item.ativo}</td>
                                                <td className="px-4 py-2 text-center text-red-500 font-medium">{item.inativo}</td>
                                                <td className="px-4 py-2 text-center font-bold text-gray-800 bg-gray-50/50">{item.total}</td>
                                            </tr>
                                        )) : (
                                            <tr><td colSpan="5" className="px-4 py-4 text-center text-gray-400 text-xs font-medium">Nenhum equipamento registrado.</td></tr>
                                        )}
                                    </tbody>
                                    <tfoot className="bg-gray-100 font-black text-gray-800 text-xs uppercase sticky bottom-0 z-10 shadow-[0_-1px_2px_rgba(0,0,0,0.05)]">
                                        <tr>
                                            <td colSpan="2" className="px-4 py-3 text-right bg-gray-100">TOTAIS ASSISTÊNCIA VENTILATÓRIA:</td>
                                            <td className="px-4 py-3 text-center text-green-700 bg-gray-100">{consolidatedEquipmentData.vent.reduce((acc, curr) => acc + curr.ativo, 0)}</td>
                                            <td className="px-4 py-3 text-center text-red-600 bg-gray-100">{consolidatedEquipmentData.vent.reduce((acc, curr) => acc + curr.inativo, 0)}</td>
                                            <td className="px-4 py-3 text-center bg-gray-200">{consolidatedEquipmentData.vent.reduce((acc, curr) => acc + curr.total, 0)}</td>
                                        </tr>
                                    </tfoot>
                                </table>
                            </div>
                        </div>

                        {/* Equipamentos Gerais */}
                        <div>
                            <h4 className="text-sm font-bold text-blue-700 uppercase tracking-wider mb-3 flex items-center gap-2 border-b border-blue-100 pb-2">
                                <div className="w-2 h-2 rounded-full bg-blue-400"></div>
                                Equipamentos Gerais
                            </h4>
                            <div className="overflow-x-auto border border-gray-200 rounded-lg max-h-[400px] overflow-y-auto custom-scrollbar">
                                <table className="w-full text-left text-sm text-gray-600">
                                    <thead className="bg-gray-50 text-gray-500 text-[10px] uppercase sticky top-0 shadow-sm z-10">
                                        <tr>
                                            <th className="px-4 py-3 font-bold bg-gray-50">Tipo</th>
                                            <th className="px-4 py-3 font-bold bg-gray-50">Modelo</th>
                                            <th className="px-4 py-3 font-bold text-center bg-gray-50 text-green-600">Ativo</th>
                                            <th className="px-4 py-3 font-bold text-center bg-gray-50 text-red-500">Inativo</th>
                                            <th className="px-4 py-3 font-bold text-center bg-gray-100 text-gray-800">Total Geral</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-gray-100">
                                        {consolidatedEquipmentData.gerais.length > 0 ? consolidatedEquipmentData.gerais.map((item, idx) => (
                                            <tr key={idx} className="hover:bg-gray-50 transition-colors">
                                                <td className="px-4 py-2 font-medium">{item.type}</td>
                                                <td className="px-4 py-2">{item.model}</td>
                                                <td className="px-4 py-2 text-center text-green-600 font-bold">{item.ativo}</td>
                                                <td className="px-4 py-2 text-center text-red-500 font-medium">{item.inativo}</td>
                                                <td className="px-4 py-2 text-center font-bold text-gray-800 bg-gray-50/50">{item.total}</td>
                                            </tr>
                                        )) : (
                                            <tr><td colSpan="5" className="px-4 py-4 text-center text-gray-400 text-xs font-medium">Nenhum equipamento registrado.</td></tr>
                                        )}
                                    </tbody>
                                    <tfoot className="bg-gray-100 font-black text-gray-800 text-xs uppercase sticky bottom-0 z-10 shadow-[0_-1px_2px_rgba(0,0,0,0.05)]">
                                        <tr>
                                            <td colSpan="2" className="px-4 py-3 text-right bg-gray-100">TOTAIS EQUIPAMENTOS GERAIS:</td>
                                            <td className="px-4 py-3 text-center text-green-700 bg-gray-100">{consolidatedEquipmentData.gerais.reduce((acc, curr) => acc + curr.ativo, 0)}</td>
                                            <td className="px-4 py-3 text-center text-red-600 bg-gray-100">{consolidatedEquipmentData.gerais.reduce((acc, curr) => acc + curr.inativo, 0)}</td>
                                            <td className="px-4 py-3 text-center bg-gray-200">{consolidatedEquipmentData.gerais.reduce((acc, curr) => acc + curr.total, 0)}</td>
                                        </tr>
                                    </tfoot>
                                </table>
                            </div>
                        </div>
                    </div>
                </div>

                {!hideMetrics && (
                    <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
                        <div
                            className="bg-red-50 p-4 border-b border-red-100 flex justify-between items-center">
                            <h3 className="font-bold text-red-800 flex items-center gap-2">
                                <AlertTriangle size={18} /> Alerta de Ociosidade (Manutenção)
                            </h3>
                        </div>
                        <div className="divide-y divide-gray-100 max-h-64 overflow-y-auto">
                            {inventory.filter(i => i.status === 'maintenance').map(item => (
                                <div key={item.id}
                                    className="p-4 flex justify-between items-center hover:bg-gray-50">
                                    <div>
                                        <p className="font-bold text-gray-800">{item.tag}</p>
                                        <p className="text-xs text-gray-500">{item.model}</p>
                                    </div>
                                    <div className="text-right">
                                        <p className="text-sm font-medium text-red-600">
                                            {formatElapsed(item.returnDate)} parados</p>
                                    </div>
                                </div>
                            ))}
                            {inventory.filter(i => i.status === 'maintenance').length === 0 && (
                                <div className="p-8 text-center text-gray-500">Nenhum equipamento quebrado no
                                    momento.</div>
                            )}
                        </div>
                    </div>
                )}

            </div>
        </div>
    );
};

export default AdminDashboard;
