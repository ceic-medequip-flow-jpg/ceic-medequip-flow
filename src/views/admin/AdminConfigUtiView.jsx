import { useState, useEffect } from 'react';
import { Settings, CheckCircle } from 'lucide-react';
import { supabase } from '../../supabaseClient';
import { LOCATIONS } from '../../constants/catalog';

export const AdminConfigUtiView = ({ showNotification }) => {
    const [configs, setConfigs] = useState([]);
    const [isLoading, setIsLoading] = useState(true);
    const [isSaving, setIsSaving] = useState(false);

    useEffect(() => {
        const fetchData = async () => {
            setIsLoading(true);
            try {
                const { data: configData, error: configError } = await supabase.from('config_uti_leitos').select('*');
                if (configError) throw configError;

                const { data: eqData } = await supabase.from('equipamentos').select('location');
                const { data: reqData } = await supabase.from('pedidos').select('sector');

                const set = new Set(LOCATIONS.map(l => String(l).trim().toUpperCase()));
                if (eqData) eqData.forEach(d => { if (d.location) set.add(d.location.trim().toUpperCase()); });
                if (reqData) reqData.forEach(d => { if (d.sector) set.add(d.sector.trim().toUpperCase()); });

                const allSectors = Array.from(set).sort();

                const initialConfigs = allSectors.map(sectorName => {
                    const existing = (configData || []).find(c => c.setor === sectorName);
                    return {
                        setor: sectorName,
                        is_uti: !!existing,
                        quantidade_leitos: existing ? existing.quantidade_leitos : 0,
                        id: existing ? existing.id : null
                    };
                });

                initialConfigs.sort((a, b) => (b.is_uti ? 1 : 0) - (a.is_uti ? 1 : 0));
                setConfigs(initialConfigs);
            } catch (error) {
                console.error(error);
                showNotification('error', 'Erro ao carregar configurações de UTI.');
            } finally {
                setIsLoading(false);
            }
        };
        fetchData();
    }, []);

    const handleSave = async () => {
        setIsSaving(true);
        try {
            const utis = configs.filter(c => c.is_uti);

            const { error: delError } = await supabase.from('config_uti_leitos').delete().neq('id', '00000000-0000-0000-0000-000000000000');
            if (delError) throw delError;

            if (utis.length > 0) {
                const inserts = utis.map(u => ({ setor: u.setor, quantidade_leitos: parseInt(u.quantidade_leitos) || 0 }));
                const { error: insError } = await supabase.from('config_uti_leitos').insert(inserts);
                if (insError) throw insError;
            }

            showNotification('success', 'Configurações de leitos atualizadas com sucesso!');
        } catch (error) {
            console.error(error);
            showNotification('error', 'Erro ao salvar configurações.');
        } finally {
            setIsSaving(false);
        }
    };

    const updateConfig = (idx, field, value) => {
        const newConfigs = [...configs];
        newConfigs[idx][field] = value;
        setConfigs(newConfigs);
    };

    if (isLoading) return <div className="p-8 text-center text-gray-500">Carregando configurações...</div>;

    return (
        <div className="animate-fade-in p-6 max-w-4xl mx-auto space-y-6">
            <div className="flex justify-between items-center">
                <h2 className="text-2xl font-bold text-gray-800 flex items-center">
                    <Settings className="mr-2 text-blue-600" /> Configuração de Leitos de UTI
                </h2>
                <button onClick={handleSave} disabled={isSaving} className="btn-primary flex items-center">
                    {isSaving ? 'Salvando...' : <><CheckCircle size={18} className="mr-2" /> Salvar Configurações</>}
                </button>
            </div>

            <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
                <div className="p-4 border-b border-gray-100 bg-gray-50">
                    <p className="text-sm text-gray-600">
                        Marque os setores que funcionam como UTI e informe a quantidade total de leitos.
                    </p>
                </div>
                <div className="overflow-x-auto max-h-[600px]">
                    <table className="w-full text-sm text-left">
                        <thead className="bg-white border-b border-gray-100 text-gray-500 sticky top-0">
                            <tr>
                                <th className="p-4 font-semibold w-24 text-center">É UTI?</th>
                                <th className="p-4 font-semibold">Setor / Unidade</th>
                                <th className="p-4 font-semibold w-48 text-center">Qtd. de Leitos</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                            {configs.map((c, idx) => (
                                <tr key={c.setor} className={`hover:bg-gray-50 transition-colors ${c.is_uti ? 'bg-blue-50/30' : ''}`}>
                                    <td className="p-4 text-center">
                                        <input
                                            type="checkbox"
                                            className="w-5 h-5 text-blue-600 rounded focus:ring-blue-500"
                                            checked={c.is_uti}
                                            onChange={(e) => updateConfig(idx, 'is_uti', e.target.checked)}
                                        />
                                    </td>
                                    <td className="p-4 font-medium text-gray-800">{c.setor}</td>
                                    <td className="p-4 text-center">
                                        <input
                                            type="number"
                                            min="0"
                                            disabled={!c.is_uti}
                                            className="input w-24 text-center"
                                            value={c.quantidade_leitos}
                                            onChange={(e) => updateConfig(idx, 'quantidade_leitos', e.target.value)}
                                        />
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
};

export default AdminConfigUtiView;
