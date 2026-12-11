import { useState, useMemo, useEffect, useRef } from 'react';
import { ArrowUpRight, Clock, ClipboardList, BadgeCheck, Volume2, VolumeX, Truck } from 'lucide-react';
import logoCeic from '../../assets/logo-ceic.png';
import { DEBUG_LOGS } from '../../utils/helpers';
import { PendingRequestCard } from '../../components/PendingRequestCard';

export const OperatorDashboard = ({ requests, inventory, onViewChange, onFulfill, showNotification, onProcessPickup,
    onCancelRequest, onNotifyRequester, onClaimPickup, soundEnabled, setSoundEnabled }) => {
    const [filter, setFilter] = useState('all');
    const [activeTab, setActiveTab] = useState('fila'); // 'fila' | 'pendencias'
    // (fix) soundEnabled vem do App via props
    const pending = requests.filter(r => {
        // Ignorar pedidos que são transferências de remanejamento (possuem transfer_to ou kind === 'remanejamento')
        if (r.status === 'in_transfer' && (r.transfer_to || r.kind === 'remanejamento')) return false;

        if (r.status === 'pending' || r.status === 'waitlisted' || r.status === 'pickup_requested' || r.status === 'in_transfer') return true;
        return false;
    });

    const isFirstRender = useRef(true);
    const prevSeenIds = useRef(new Set());

    const playNotificationSound = () => {
        try {
            // Disparar popup do sistema operacional (Browser Notification)
            if ("Notification" in window && Notification.permission === "granted") {
                try {
                    new Notification("Novo Pedido na CEIC", {
                        body: "Há um novo pedido pendente no dashboard.",
                        icon: logoCeic
                    });
                } catch (e) {
                    if (DEBUG_LOGS) console.log("Erro ao emitir Notification", e);
                }
            }

            const AudioCtx = window.AudioContext || window.webkitAudioContext;
            if (!AudioCtx) return;
            const ctx = new AudioCtx();

            // Toca um beep duplo rápido
            const playBeep = (freq, startTime, duration) => {
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();
                osc.connect(gain);
                gain.connect(ctx.destination);
                osc.type = 'sine';
                osc.frequency.setValueAtTime(freq, ctx.currentTime + startTime);

                gain.gain.setValueAtTime(0, ctx.currentTime + startTime);
                gain.gain.linearRampToValueAtTime(0.5, ctx.currentTime + startTime + 0.05);
                gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + startTime + duration);

                osc.start(ctx.currentTime + startTime);
                osc.stop(ctx.currentTime + startTime + duration);
            };

            playBeep(880, 0, 0.2); // Nota A5
            playBeep(1046.50, 0.2, 0.4); // Nota C6
        } catch (err) {
            if (DEBUG_LOGS) console.log("Áudio bloqueado ou falhou", err);
        }
    };

    useEffect(() => {
        if (isFirstRender.current) {
            isFirstRender.current = false;
            prevSeenIds.current = new Set(pending.map(p => p.id));
            return;
        }

        const currentIds = new Set(pending.map(p => p.id));
        let hasNew = false;

        for (const id of currentIds) {
            if (!prevSeenIds.current.has(id)) {
                hasNew = true;
                break;
            }
        }

        if (hasNew && soundEnabled) {
            playNotificationSound();
        }

        prevSeenIds.current = currentIds;
    }, [pending, soundEnabled]);

    const urgentCount = pending.filter(r => r.isUrgent).length;
    const cleaningCount = inventory.filter(i => i.status === 'cleaning').length;
    const maintenanceCount = inventory.filter(i => i.status === 'maintenance').length;

    const filteredPending = pending.filter(r => filter === 'all' || (filter === 'urgent' && r.isUrgent));

    const sortedSections = useMemo(() => {
        const sortChronological = (arr) => [...arr].sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));

        const sortPriority = (arr) => {
            let items = [...arr];
            const nonTevItems = [];
            const tevItemsByPriority = { 1: [], 2: [], 3: [], 4: [] };

            items.forEach(req => {
                if (req.tevPriority != null) {
                    const p = req.tevPriority;
                    if (!tevItemsByPriority[p]) tevItemsByPriority[p] = [];
                    tevItemsByPriority[p].push(req);
                } else {
                    nonTevItems.push(req);
                }
            });

            const sortedTevItems = [];
            [1, 2, 3, 4].forEach(p => {
                let pItems = tevItemsByPriority[p];
                if (pItems && pItems.length > 0) {
                    const groups = { 'Clínico': [], 'Cirúrgico': [], 'Perioperatório': [], 'Obstétrica': [], 'Outros': [] };
                    pItems.forEach(r => {
                        const g = r.tevGroup || 'Outros';
                        if (groups[g]) groups[g].push(r);
                        else groups['Outros'].push(r);
                    });
                    Object.keys(groups).forEach(g => {
                        groups[g].sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));
                    });
                    const order = ['Clínico', 'Cirúrgico', 'Perioperatório', 'Obstétrica', 'Outros'];
                    let added = true;
                    while (added) {
                        added = false;
                        order.forEach(g => {
                            if (groups[g].length > 0) {
                                sortedTevItems.push(groups[g].shift());
                                added = true;
                            }
                        });
                    }
                }
            });

            return items.sort((a, b) => {
                const getWeight = (req) => {
                    if (req.isUrgent) return 100;
                    if (req.tevPriority === 1) return 90;
                    if (req.tevPriority === 2) return 80;
                    if (req.tevPriority === 3) return 70;
                    if (req.tevPriority === 4) return 60;
                    return 50;
                };
                const wA = getWeight(a);
                const wB = getWeight(b);
                if (wA !== wB) return wB - wA;
                if (a.tevPriority != null && b.tevPriority != null && a.tevPriority === b.tevPriority) {
                    return sortedTevItems.indexOf(a) - sortedTevItems.indexOf(b);
                }
                return new Date(a.timestamp) - new Date(b.timestamp);
            });
        };

        const novos = filteredPending.filter(r => r.status === 'pending');
        const aguardando = filteredPending.filter(r => r.status === 'in_transfer');
        const devs = filteredPending.filter(r => r.status === 'pickup_requested');
        const espera = filteredPending.filter(r => r.status === 'waitlisted');

        return {
            novosPedidos: sortChronological(novos),
            aguardandoConfirmacao: sortChronological(aguardando),
            devolucoes: sortChronological(devs),
            filaEspera: sortPriority(espera)
        };
    }, [filteredPending]);

    const inTransitEquipments = inventory.filter(i => i.transferStatus === 'in_transit');

    const filaCount = sortedSections.novosPedidos.length + sortedSections.devolucoes.length + sortedSections.filaEspera.length;
    const pendenciasCount = sortedSections.aguardandoConfirmacao.length + inTransitEquipments.length;

    return (
        <div className="space-y-6 pb-20 animate-fade-in" data-testid="operational-dashboard">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-2">
                <h2 className="text-2xl font-bold text-gray-800">Dashboard Operacional</h2>

                <button onClick={() => setSoundEnabled(!soundEnabled)}
                    className={`flex items-center gap-2 px-3 py-1.5 rounded-lg border text-sm font-bold transition-colors ${soundEnabled ? 'bg-blue-50 border-blue-200 text-blue-700 hover:bg-blue-100' : 'bg-gray-50 border-gray-200 text-gray-500 hover:bg-gray-100'}`}
                    title={soundEnabled ? 'Desativar Alerta Sonoro' : 'Ativar Alerta Sonoro'}
                >
                    {soundEnabled ?
                        <Volume2 size={18} /> :
                        <VolumeX size={18} />}
                    <span className="hidden sm:inline">{soundEnabled ? 'Alerta Ativo' : 'Alerta Mudo'}</span>
                </button>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div className={`bg-white p-4 rounded-xl shadow-sm border-l-4 border-red-500 cursor-pointer hover:bg-red-50
                transition-colors ${filter === 'urgent' ? 'ring-2 ring-red-400 bg-red-50/50' : ''}`} onClick={() =>
                        setFilter('urgent')}>
                    <p className="text-xs font-bold text-gray-400 uppercase">Urgências Pendentes</p>
                    <p className="text-3xl font-bold text-red-600">{urgentCount}</p>
                </div>
                <div className={`bg-white p-4 rounded-xl shadow-sm border-l-4 border-blue-500 cursor-pointer
                hover:bg-blue-50 transition-colors ${filter === 'all' ? 'ring-2 ring-blue-400 bg-blue-50/50' : ''}`}
                    onClick={() => setFilter('all')}>
                    <p className="text-xs font-bold text-gray-400 uppercase">Total Pendente</p>
                    <p className="text-3xl font-bold text-blue-600">{pending.length}</p>
                </div>
                <div className="bg-white p-4 rounded-xl shadow-sm border-l-4 border-yellow-500 cursor-pointer hover:bg-yellow-50 transition-colors"
                    onClick={() => onViewChange('manutencao')}>
                    <p className="text-xs font-bold text-gray-400 uppercase">Em Higienização</p>
                    <p className="text-3xl font-bold text-yellow-600">{cleaningCount}</p>
                </div>
                <div className="bg-white p-4 rounded-xl shadow-sm border-l-4 border-orange-500 cursor-pointer hover:bg-orange-50 transition-colors"
                    onClick={() => onViewChange('reparo')}>
                    <p className="text-xs font-bold text-gray-400 uppercase">Manutenção</p>
                    <p className="text-3xl font-bold text-orange-600">{maintenanceCount}</p>
                </div>
            </div>

            {/* MENU SUPERIOR DE ABAS EMBAIXO DOS CARDS */}
            <div className="bg-white p-1.5 rounded-xl shadow-sm border border-gray-200 flex flex-col sm:flex-row gap-1.5">
                <button
                    type="button"
                    onClick={() => setActiveTab('fila')}
                    className={`flex-1 flex items-center justify-center gap-2.5 px-4 py-3 rounded-lg font-bold text-sm transition-all ${
                        activeTab === 'fila'
                            ? 'bg-blue-600 text-white shadow-sm'
                            : 'text-gray-600 hover:bg-gray-100 hover:text-gray-800'
                    }`}
                >
                    <ClipboardList size={18} />
                    <span>Aguardando Atendimento</span>
                    <span className={`px-2 py-0.5 rounded-full text-xs font-extrabold ${
                        activeTab === 'fila'
                            ? 'bg-white/20 text-white'
                            : 'bg-blue-100 text-blue-700'
                    }`}>
                        {filaCount}
                    </span>
                </button>

                <button
                    type="button"
                    onClick={() => setActiveTab('pendencias')}
                    className={`flex-1 flex items-center justify-center gap-2.5 px-4 py-3 rounded-lg font-bold text-sm transition-all ${
                        activeTab === 'pendencias'
                            ? 'bg-blue-600 text-white shadow-sm'
                            : 'text-gray-600 hover:bg-gray-100 hover:text-gray-800'
                    }`}
                >
                    <Truck size={18} />
                    <span>Pendências de Movimentação</span>
                    <span className={`px-2 py-0.5 rounded-full text-xs font-extrabold ${
                        activeTab === 'pendencias'
                            ? 'bg-white/20 text-white'
                            : 'bg-amber-100 text-amber-800'
                    }`}>
                        {pendenciasCount}
                    </span>
                </button>
            </div>

            {activeTab === 'fila' && (
                <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-visible animate-fade-in">
                    <div className="p-4 border-b border-gray-100 flex justify-between items-center bg-gray-50 rounded-t-xl">
                        <h3 className="font-bold text-gray-700 flex items-center">
                            <ClipboardList className="mr-2" size={20} /> Fila de Solicitações {filter === 'urgent' && <span
                                className="text-red-500 ml-2">(Filtrando Urgências)</span>}
                        </h3>
                        <span className="text-xs text-gray-500">{filaCount} aguardando</span>
                    </div>
                    <div className="flex flex-col gap-6 p-6 bg-gray-50/50">
                        {filaCount === 0 ? (
                            <div className="p-8 text-center text-gray-400">
                                Nenhuma solicitação encontrada no filtro atual.
                            </div>
                        ) : (
                            <>
                                {sortedSections.novosPedidos.length > 0 && (
                                    <div className="border-2 border-blue-200 rounded-xl overflow-visible shadow-sm bg-white">
                                        <div className="bg-blue-50 px-5 py-3 border-b-2 border-blue-200 rounded-t-[10px] font-extrabold text-blue-900 text-base flex items-center gap-2">
                                            <BadgeCheck size={18} /> Novos Pedidos ({sortedSections.novosPedidos.length})
                                        </div>
                                        <div className="divide-y divide-gray-100">
                                            {sortedSections.novosPedidos.map(req => (
                                                <PendingRequestCard key={req.id} req={req} inventory={inventory} onFulfill={onFulfill}
                                                    showNotification={showNotification} onProcessPickup={onProcessPickup} onCancel={onCancelRequest}
                                                    onNotifyRequester={onNotifyRequester} onClaimPickup={onClaimPickup} />
                                            ))}
                                        </div>
                                    </div>
                                )}

                                {sortedSections.devolucoes.length > 0 && (
                                    <div className="border-2 border-purple-200 rounded-xl overflow-visible shadow-sm bg-white">
                                        <div className="bg-purple-50 px-5 py-3 border-b-2 border-purple-200 rounded-t-[10px] font-extrabold text-purple-900 text-base flex items-center gap-2">
                                            <Truck size={18} /> Devoluções Solicitadas ({sortedSections.devolucoes.length})
                                        </div>
                                        <div className="divide-y divide-gray-100">
                                            {sortedSections.devolucoes.map(req => (
                                                <PendingRequestCard key={req.id} req={req} inventory={inventory} onFulfill={onFulfill}
                                                    showNotification={showNotification} onProcessPickup={onProcessPickup} onCancel={onCancelRequest}
                                                    onNotifyRequester={onNotifyRequester} onClaimPickup={onClaimPickup} />
                                            ))}
                                        </div>
                                    </div>
                                )}

                                {sortedSections.filaEspera.length > 0 && (
                                    <div className="border-2 border-orange-200 rounded-xl overflow-visible shadow-sm bg-white">
                                        <div className="bg-orange-50 px-5 py-3 border-b-2 border-orange-200 rounded-t-[10px] font-extrabold text-orange-900 text-base flex items-center gap-2">
                                            <Clock size={18} /> Fila de Espera ({sortedSections.filaEspera.length})
                                        </div>
                                        <div className="divide-y divide-gray-100">
                                            {sortedSections.filaEspera.map(req => (
                                                <PendingRequestCard key={req.id} req={req} inventory={inventory} onFulfill={onFulfill}
                                                    showNotification={showNotification} onProcessPickup={onProcessPickup} onCancel={onCancelRequest}
                                                    onNotifyRequester={onNotifyRequester} onClaimPickup={onClaimPickup} />
                                            ))}
                                        </div>
                                    </div>
                                )}
                            </>
                        )}
                    </div>
                </div>
            )}

            {activeTab === 'pendencias' && (
                <div className="space-y-6 animate-fade-in">
                    <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-visible">
                        <div className="p-4 border-b border-gray-100 flex justify-between items-center bg-gray-50 rounded-t-xl">
                            <h3 className="font-bold text-gray-700 flex items-center">
                                <ArrowUpRight className="mr-2 text-green-600" size={20} /> Aguardando Confirmação do Setor {filter === 'urgent' && <span
                                    className="text-red-500 ml-2">(Filtrando Urgências)</span>}
                            </h3>
                            <span className="text-xs text-gray-500">{sortedSections.aguardandoConfirmacao.length} aguardando aceite</span>
                        </div>
                        <div className="p-6 bg-gray-50/50">
                            {sortedSections.aguardandoConfirmacao.length === 0 ? (
                                <div className="p-8 text-center text-gray-400">
                                    Nenhum pedido aguardando confirmação do setor no momento.
                                </div>
                            ) : (
                                <div className="border-2 border-green-200 rounded-xl overflow-visible shadow-sm bg-white">
                                    <div className="bg-green-50 px-5 py-3 border-b-2 border-green-200 rounded-t-[10px] font-extrabold text-green-900 text-base flex items-center gap-2">
                                        <ArrowUpRight size={18} /> Aguardando Confirmação do Setor ({sortedSections.aguardandoConfirmacao.length})
                                    </div>
                                    <div className="divide-y divide-gray-100">
                                        {sortedSections.aguardandoConfirmacao.map(req => (
                                            <PendingRequestCard key={req.id} req={req} inventory={inventory} onFulfill={onFulfill}
                                                showNotification={showNotification} onProcessPickup={onProcessPickup} onCancel={onCancelRequest}
                                                onNotifyRequester={onNotifyRequester} onClaimPickup={onClaimPickup} />
                                        ))}
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>

                    <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-visible">
                        <div className="p-4 border-b border-gray-100 flex justify-between items-center bg-gray-50 rounded-t-xl">
                            <h3 className="font-bold text-gray-700 flex items-center">
                                <Truck className="mr-2 text-blue-600" size={20} /> Equipamentos em Trânsito (Transferências)
                            </h3>
                            <span className="text-xs text-gray-500">{inTransitEquipments.length} em trânsito</span>
                        </div>
                        <div className="divide-y divide-gray-100 p-4 space-y-3">
                            {inTransitEquipments.length === 0 ? (
                                <div className="p-8 text-center text-gray-400">Nenhum equipamento em trânsito no momento.</div>
                            ) : (
                                inTransitEquipments.map(item => (
                                    <div key={item.id} className="p-3 bg-blue-50/50 border border-blue-100 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                        <div className="flex flex-col">
                                            <span className="font-bold text-blue-800">{item.type || item.model || 'Equipamento'} - {item.tag}</span>
                                            <span className="text-xs text-gray-600 mt-1">De: <strong>{item.location}</strong> ➔ Para: <strong>{item.transferTo}{item.transferToBed ? ` (${item.transferToBed})` : ''}</strong></span>
                                        </div>
                                        <span className="text-xs bg-blue-100 text-blue-800 font-bold px-2 py-1 rounded w-fit">Aguardando Recebimento</span>
                                    </div>
                                ))
                            )}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default OperatorDashboard;
