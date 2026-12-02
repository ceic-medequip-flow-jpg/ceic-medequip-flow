import { useState, useMemo } from 'react';
import { Package, Activity, Clock, CheckCircle, Search, BadgeCheck, MapPin, XCircle, LineChart } from 'lucide-react';
import { supabase } from '../../supabaseClient';
import { mapPedido, getCategoryForType, getSlaInfo } from '../../utils/helpers';

export const AdminIndicators = ({ inventory, requests }) => {
    const [selectedCategory, setSelectedCategory] = useState('ALL');
    const [selectedEquipment, setSelectedEquipment] = useState('');

    const todayStr = new Date().toISOString().substring(0, 10);
    const [startDate, setStartDate] = useState(`${todayStr}T00:00`);
    const [endDate, setEndDate] = useState(`${todayStr}T23:59`);
    const [appliedStart, setAppliedStart] = useState(`${todayStr}T00:00`);
    const [appliedEnd, setAppliedEnd] = useState(`${todayStr}T23:59`);
    const [historicalData, setHistoricalData] = useState(null);
    const [isLoadingIndicators, setIsLoadingIndicators] = useState(false);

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
    };

    const handleApplyFilter = async () => {
        setAppliedStart(startDate);
        setAppliedEnd(endDate);
        setIsLoadingIndicators(true);
        try {
            let allData = [];
            let from = 0;
            const step = 1000;

            while (true) {
                const { data, error } = await supabase
                    .from('pedidos')
                    .select('*, catalogo_equipamentos(instrucao_devolucao)')
                    .gte('created_at', new Date(startDate).toISOString())
                    .lte('created_at', new Date(endDate).toISOString())
                    .range(from, from + step - 1);

                if (error) throw error;
                if (!data || data.length === 0) break;

                allData = allData.concat(data);
                if (data.length < step) break; // Finished loading all pages
                from += step;
            }
            setHistoricalData(allData.map(mapPedido));
        } catch (err) {
            console.error('Erro ao buscar dados históricos', err);
        }
        setIsLoadingIndicators(false);
    };

    const baseInventory = inventory;
    const baseRequests = (historicalData || requests).filter(r => isWithinRange(r.timestamp));

    const availableEquipments = useMemo(() => {
        const set = new Set();
        baseInventory.forEach(i => {
            if (selectedCategory === 'ALL' || getCategoryForType(i.type) === selectedCategory) {
                if (i.type) set.add(i.type);
            }
        });
        baseRequests.forEach(r => {
            if (selectedCategory === 'ALL' || getCategoryForType(r.equipmentType) === selectedCategory) {
                if (r.equipmentType) set.add(r.equipmentType);
            }
        });
        return Array.from(set).sort();
    }, [baseInventory, baseRequests, selectedCategory]);

    const filteredInventory = baseInventory.filter(i => {
        const catMatch = selectedCategory === 'ALL' || getCategoryForType(i.type) === selectedCategory;
        const equipMatch = !selectedEquipment || i.type === selectedEquipment;
        return catMatch && equipMatch;
    });

    const filteredRequests = baseRequests.filter(r => {
        const catMatch = selectedCategory === 'ALL' || getCategoryForType(r.equipmentType) === selectedCategory;
        const equipMatch = !selectedEquipment || r.equipmentType === selectedEquipment;
        return catMatch && equipMatch;
    });

    const totalInventory = filteredInventory.length;
    const availableRate = totalInventory > 0 ? Math.round((filteredInventory.filter(i => i.status
        === 'available').length / totalInventory) * 100) : 0;
    const maintRate = totalInventory > 0 ? Math.round((filteredInventory.filter(i => ['maintenance', 'preventive', 'reparo'].includes(i.status)).length / totalInventory) * 100) : 0;

    const totalRequests = filteredRequests.length;
    const urgentRequests = filteredRequests.filter(r => r.isUrgent).length;
    const urgentRate = totalRequests > 0 ? Math.round((urgentRequests / totalRequests) * 100) : 0;

    const cancelledRequests = filteredRequests.filter(r => ['cancelled', 'canceled', 'cancelado'].includes(r.status)).length;
    const cancelRate = totalRequests > 0 ? Math.round((cancelledRequests / totalRequests) * 100) :
        0;

    const completedReturns = filteredRequests.filter(r => ['return_pickup', 'recolhimento'].includes(r.kind) && ['completed', 'concluido'].includes(r.status)).length;

    const reqCounts = filteredRequests.reduce((acc, req) => {
        if (req.equipmentType) {
            acc[req.equipmentType] = (acc[req.equipmentType] || 0) + 1;
        }
        return acc;
    }, {});
    const topRequested = Object.entries(reqCounts)
        .sort((a, b) => b[1] - a[1]);

    const sectorCounts = filteredRequests.reduce((acc, req) => {
        const sec = req.sector || req.unit || 'Não informado';
        acc[sec] = (acc[sec] || 0) + 1;
        return acc;
    }, {});
    const topSectors = Object.entries(sectorCounts)
        .sort((a, b) => b[1] - a[1]);

    const approvedRequestsWithTime = filteredRequests.filter(r => ['approved', 'aprovado', 'delivered', 'completed', 'in_transit', 'in_transfer'].includes(r.status) &&
        r.fulfilledAt);
    let totalFulfillmentTimeMs = 0;
    let slaMetCount = 0;

    const parseTs = (ts) => {
        if (!ts) return NaN;
        let str = String(ts);
        if (str.includes(' ') && !str.includes('T')) str = str.replace(' ', 'T');
        return new Date(str).getTime();
    };

    approvedRequestsWithTime.forEach(r => {
        const start = parseTs(r.timestamp);
        const end = parseTs(r.fulfilledAt);
        const diff = Math.max(0, end - start);
        if (!isNaN(diff)) {
            totalFulfillmentTimeMs += diff;
            const slaLimitMs = getSlaInfo(r).ms;
            if (diff <= slaLimitMs) slaMetCount++;
        }
    }); const
        avgFulfillmentTimeMs = approvedRequestsWithTime.length > 0 ? totalFulfillmentTimeMs /
            approvedRequestsWithTime.length : 0;
    const avgFulfillmentHours = Math.floor(avgFulfillmentTimeMs / 3600000);
    const avgFulfillmentMins = Math.floor((avgFulfillmentTimeMs % 3600000) / 60000);
    const formattedTMA = approvedRequestsWithTime.length > 0 ? (avgFulfillmentHours > 0
        ? `${avgFulfillmentHours}h ${avgFulfillmentMins.toString().padStart(2, '0')}m`
        : `${avgFulfillmentMins}m`) : '--';

    const slaComplianceRate = approvedRequestsWithTime.length > 0 ? Math.round((slaMetCount /
        approvedRequestsWithTime.length) * 100) : 0;

    const TABS = [
        { id: 'ALL', label: 'Visão Global' },
        { id: 'GERAIS', label: 'Equipamentos Gerais' },
        { id: 'VENTILATORIA', label: 'Assistência Ventilatória' }
    ];

    return (
        <div className="space-y-6 pb-20 animate-fade-in max-w-6xl mx-auto" data-testid="management-dashboard">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <h2 className="text-2xl font-bold text-gray-800 flex items-center gap-2">
                    <LineChart className="text-purple-600" /> Indicadores de Performance
                </h2>
                <div className="flex flex-wrap items-end gap-2 bg-white p-2 rounded-lg border border-gray-200 shadow-sm w-full md:w-auto">
                    {selectedCategory !== 'ALL' && (
                        <div className="flex flex-col w-full sm:w-auto">
                            <label className="text-[10px] font-bold text-gray-500 uppercase">Equipamento</label>
                            <select
                                className="bg-gray-50 border border-gray-200 rounded text-xs px-2 py-1.5 outline-none focus:border-purple-500 w-full min-w-[150px]"
                                value={selectedEquipment}
                                onChange={e => setSelectedEquipment(e.target.value)}
                            >
                                <option value="">Todos (Visão Geral)</option>
                                {availableEquipments.map(opt => (
                                    <option key={opt} value={opt}>{opt}</option>
                                ))}
                            </select>
                        </div>
                    )}
                    <div className="flex flex-col w-full sm:w-auto">
                        <label className="text-[10px] font-bold text-gray-500 uppercase">Início</label>
                        <input type="datetime-local" data-testid="report-filter-start"
                            className="bg-gray-50 border border-gray-200 rounded text-xs px-2 py-1.5 outline-none focus:border-purple-500 w-full"
                            value={startDate} onChange={e => setStartDate(e.target.value)} />
                    </div>
                    <div className="flex flex-col w-full sm:w-auto">
                        <label className="text-[10px] font-bold text-gray-500 uppercase">Fim</label>
                        <input type="datetime-local" data-testid="report-filter"
                            className="bg-gray-50 border border-gray-200 rounded text-xs px-2 py-1.5 outline-none focus:border-purple-500 w-full"
                            value={endDate} onChange={e => setEndDate(e.target.value)} />
                    </div>
                    <button
                        onClick={handleApplyFilter}
                        disabled={isLoadingIndicators}
                        className="w-full sm:w-auto bg-purple-600 hover:bg-purple-700 text-white font-bold py-1.5 px-3 rounded text-xs shadow-sm transition-colors flex items-center justify-center gap-1 disabled:opacity-50"
                    >
                        {isLoadingIndicators ? 'Carregando...' : <><Search size={14} /> Atualizar</>}
                    </button>
                </div>
            </div>

            <div
                className="flex bg-white rounded-xl shadow-sm border border-gray-200 p-1 overflow-x-auto">
                {TABS.map(tab => (
                    <button key={tab.id} onClick={() => { setSelectedCategory(tab.id); setSelectedEquipment(''); }}
                        className={`flex-1 py-2.5 px-4 text-sm font-bold rounded-lg whitespace-nowrap
                                        transition-colors ${selectedCategory === tab.id ? 'bg-purple-600 text-white shadow-md shadow-purple-200' : 'text-gray-600 hover:bg-gray-50'}`}
                    >
                        {tab.label}
                    </button>
                ))}
            </div>

            <div key={selectedCategory} className="space-y-6 animate-fade-in">
                <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                    <div className="bg-white p-5 rounded-xl shadow-sm border border-gray-200" data-testid="metrics-card">
                        <p className="text-xs font-bold text-gray-500 uppercase">Total de
                            Solicitações</p>
                        <p className="text-3xl font-black text-gray-800 mt-1">{totalRequests}</p>
                        <p className="text-xs text-gray-400 mt-2">No período/categoria</p>
                    </div>
                    <div className="bg-white p-5 rounded-xl shadow-sm border border-gray-200" data-testid="metrics-card">
                        <p className="text-xs font-bold text-gray-500 uppercase">Disponibilidade de
                            Frota</p>
                        <div className="flex items-baseline gap-2 mt-1">
                            <p className="text-3xl font-black text-blue-600">{availableRate}%</p>
                        </div>
                        <div className="w-full bg-gray-100 h-1.5 rounded-full mt-2 overflow-hidden">
                            <div className="bg-blue-500 h-full transition-all duration-500"
                                style={{ width: `${availableRate}%` }}></div>
                        </div>
                    </div>
                    <div className="bg-white p-5 rounded-xl shadow-sm border border-gray-200" data-testid="metrics-card">
                        <p className="text-xs font-bold text-gray-500 uppercase">Taxa de Urgências
                        </p>
                        <div className="flex items-baseline gap-2 mt-1">
                            <p className="text-3xl font-black text-red-600">{urgentRate}%</p>
                        </div>
                        <div className="w-full bg-gray-100 h-1.5 rounded-full mt-2 overflow-hidden">
                            <div className="bg-red-500 h-full transition-all duration-500"
                                style={{ width: `${urgentRate}%` }}></div>
                        </div>
                    </div>
                    <div className="bg-white p-5 rounded-xl shadow-sm border border-gray-200" data-testid="metrics-card">
                        <p className="text-xs font-bold text-gray-500 uppercase">Taxa de Quebra /
                            Manut.</p>
                        <div className="flex items-baseline gap-2 mt-1">
                            <p className="text-3xl font-black text-orange-600">{maintRate}%</p>
                        </div>
                        <div className="w-full bg-gray-100 h-1.5 rounded-full mt-2 overflow-hidden">
                            <div className="bg-orange-500 h-full transition-all duration-500"
                                style={{ width: `${maintRate}%` }}></div>
                        </div>
                    </div>
                </div>

                <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-5 mt-6 mb-6" data-testid="report-card">
                    <h3 className="font-bold text-gray-800 mb-4 flex items-center gap-2">
                        <Clock size={18} className="text-blue-500" /> Indicadores de Nível de
                        Serviço (SLA)
                    </h3>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <div
                            className="bg-blue-50 p-4 rounded-lg border border-blue-100 flex items-center justify-between">
                            <div>
                                <p className="text-xs font-bold text-blue-800 uppercase mb-1">Tempo
                                    Médio (TMA)</p>
                                <p className="text-2xl font-black text-blue-900">{formattedTMA}</p>
                                <p className="text-xs text-blue-600 mt-1">Meta Dinâmica: 15m / 20m /
                                    2h</p>
                            </div>
                            <div className="bg-white p-3 rounded-full text-blue-500 shadow-sm">
                                <Activity size={24} />
                            </div>
                        </div>

                        <div className={`p-4 rounded-lg border flex items-center justify-between
                                                ${approvedRequestsWithTime.length > 0 && slaComplianceRate >= 90 ?
                                'bg-green-50 border-green-100' : approvedRequestsWithTime.length > 0 ?
                                    'bg-orange-50 border-orange-100' : 'bg-gray-50 border-gray-100'}`}>
                            <div>
                                <p className={`text-xs font-bold uppercase mb-1
                                                        ${approvedRequestsWithTime.length > 0 && slaComplianceRate >= 90
                                        ? 'text-green-800' : approvedRequestsWithTime.length > 0 ?
                                            'text-orange-800' : 'text-gray-500'}`}>Conformidade SLA</p>
                                <p className={`text-2xl font-black
                                                        ${approvedRequestsWithTime.length > 0 && slaComplianceRate >= 90
                                        ? 'text-green-900' : approvedRequestsWithTime.length > 0 ?
                                            'text-orange-900' :
                                            'text-gray-700'}`}>{approvedRequestsWithTime.length > 0 ?
                                                `${slaComplianceRate}%` : '--'}</p>
                                <p className={`text-xs mt-1 ${approvedRequestsWithTime.length > 0 &&
                                    slaComplianceRate >= 90 ? 'text-green-600' :
                                    approvedRequestsWithTime.length > 0 ? 'text-orange-600' :
                                        'text-gray-400'}`}>Meta: &gt; 90% dentro do prazo</p>
                            </div>
                            <div className={`bg-white p-3 rounded-full shadow-sm
                                                    ${approvedRequestsWithTime.length > 0 && slaComplianceRate >= 90 ?
                                    'text-green-500' : approvedRequestsWithTime.length > 0 ?
                                        'text-orange-500' : 'text-gray-400'}`}>
                                <BadgeCheck size={24} />
                            </div>
                        </div>

                        <div
                            className="bg-purple-50 p-4 rounded-lg border border-purple-100 flex items-center justify-between">
                            <div>
                                <p className="text-xs font-bold text-purple-800 uppercase mb-1">
                                    Volume Base (SLA)</p>
                                <p className="text-2xl font-black text-purple-900">
                                    {approvedRequestsWithTime.length}</p>
                                <p className="text-xs text-purple-600 mt-1">Total de pedidos
                                    finalizados</p>
                            </div>
                            <div className="bg-white p-3 rounded-full text-purple-500 shadow-sm">
                                <CheckCircle size={24} />
                            </div>
                        </div>
                    </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-5" data-testid="report-card">
                        <h3 className="font-bold text-gray-800 mb-4 flex items-center gap-2">
                            <Package size={18} className="text-purple-500" /> Equipamentos Mais
                            Solicitados
                        </h3>
                        <div className="space-y-4 max-h-64 overflow-y-auto pr-2 custom-scrollbar">
                            {topRequested.length > 0 ? topRequested.map(([equip, count], index) => {
                                const maxCount = topRequested[0][1];
                                const pct = Math.round((count / maxCount) * 100);
                                return (
                                    <div key={index}>
                                        <div className="flex justify-between text-sm mb-1">
                                            <span
                                                className="font-medium text-gray-700 truncate pr-4">{equip}</span>
                                            <span className="font-bold text-gray-900">{count}</span>
                                        </div>
                                        <div
                                            className="w-full bg-gray-100 h-2 rounded-full overflow-hidden">
                                            <div className="bg-purple-500 h-full rounded-full transition-all duration-500"
                                                style={{ width: `${pct}%` }}></div>
                                        </div>
                                    </div>
                                )
                            }) : <p className="text-sm text-gray-500">Sem dados suficientes nesta
                                categoria.</p>}
                        </div>
                    </div>

                    <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-5" data-testid="report-card">
                        <h3 className="font-bold text-gray-800 mb-4 flex items-center gap-2">
                            <MapPin size={18} className="text-blue-500" /> Setores Que Mais
                            Solicitam
                        </h3>
                        <div className="space-y-4 max-h-64 overflow-y-auto pr-2 custom-scrollbar">
                            {topSectors.length > 0 ? topSectors.map(([sec, count], index) => {
                                const maxCount = topSectors[0][1];
                                const pct = Math.round((count / maxCount) * 100);
                                return (
                                    <div key={index}>
                                        <div className="flex justify-between text-sm mb-1">
                                            <span
                                                className="font-medium text-gray-700 truncate pr-4">{sec}</span>
                                            <span className="font-bold text-gray-900">{count}</span>
                                        </div>
                                        <div
                                            className="w-full bg-gray-100 h-2 rounded-full overflow-hidden">
                                            <div className="bg-blue-500 h-full rounded-full transition-all duration-500"
                                                style={{ width: `${pct}%` }}></div>
                                        </div>
                                    </div>
                                )
                            }) : <p className="text-sm text-gray-500">Sem dados suficientes nesta
                                categoria.</p>}
                        </div>
                    </div>

                    <div
                        className="bg-white rounded-xl shadow-sm border border-gray-200 p-5 md:col-span-2 flex flex-col sm:flex-row justify-between items-center gap-4">
                        <div className="flex items-center gap-4 w-full sm:w-auto">
                            <div className="p-3 bg-red-50 text-red-600 rounded-full">
                                <XCircle size={24} />
                            </div>
                            <div>
                                <p className="text-sm text-gray-500 font-bold">Solicitações
                                    Canceladas</p>
                                <p className="text-xl font-black text-gray-800">{cancelledRequests}
                                    <span
                                        className="text-xs font-normal text-gray-400">({cancelRate}%)</span>
                                </p>
                            </div>
                        </div>
                        <div className="hidden sm:block h-10 w-px bg-gray-200"></div>
                        <div className="flex items-center gap-4 w-full sm:w-auto">
                            <div className="p-3 bg-green-50 text-green-600 rounded-full">
                                <CheckCircle size={24} />
                            </div>
                            <div>
                                <p className="text-sm text-gray-500 font-bold">Pedidos Atendidos</p>
                                <p className="text-xl font-black text-gray-800">
                                    {filteredRequests.filter(r => ['approved', 'aprovado', 'delivered', 'completed', 'in_transit', 'in_transfer'].includes(r.status)).length}
                                </p>
                            </div>
                        </div>
                        <div className="hidden sm:block h-10 w-px bg-gray-200"></div>
                        <div className="flex items-center gap-4 w-full sm:w-auto">
                            <div className="p-3 bg-purple-50 text-purple-600 rounded-full">
                                <Activity size={24} />
                            </div>
                            <div>
                                <p className="text-sm text-gray-500 font-bold">Devoluções Concluídas
                                </p>
                                <p className="text-xl font-black text-gray-800">
                                    {completedReturns}</p>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div >
    );
};

export default AdminIndicators;
