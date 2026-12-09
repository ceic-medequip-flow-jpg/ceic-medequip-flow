import { LayoutDashboard, Package, AlertTriangle, Activity, Settings, User, SprayCan, ClipboardList, PlusCircle, List, MapPin, Send, BarChart3, Database, LineChart, Truck, Wrench, HelpCircle, LifeBuoy, UserPlus, ClipboardCheck } from 'lucide-react';

export const LOCATIONS = ['03DN', '03DS', '04GN', '04GS', '04CC', '04DN', '04DS', 'Centro Cirúrgico'];

export const SIDEBAR_ITEMS = [
    { id: 'admin_dashboard', label: 'Painel Gerencial', icon: BarChart3, roles: ['GESTAO', 'ADMIN', 'TESTE', 'ADMIN_TESTE', 'GERENCIAL'], group: 'Gerencial', testId: 'nav-gestao' },
    { id: 'admin_indicadores', label: 'Indicadores', icon: LineChart, roles: ['GESTAO', 'ADMIN', 'TESTE', 'ADMIN_TESTE', 'GERENCIAL'], group: 'Gerencial', testId: 'nav-relatorios' },
    { id: 'admin_frota', label: 'Gestão da Frota', icon: Database, roles: ['ADMIN', 'TESTE', 'ADMIN_TESTE', 'GERENCIAL'], group: 'Gerencial', testId: 'nav-equipamentos' },
    { id: 'admin_ocorrencias', label: 'Gestão de Ocorrências', icon: AlertTriangle, roles: ['ADMIN', 'TESTE', 'ADMIN_TESTE', 'GERENCIAL'], group: 'Gerencial' },
    { id: 'admin_remanejamento', label: 'Remanejamento', icon: Send, roles: ['ADMIN', 'TESTE', 'ADMIN_TESTE', 'GERENCIAL'], group: 'Gerencial' },
    { id: 'admin_config_uti', label: 'Config. Leitos UTI', icon: Settings, roles: ['ADMIN', 'TESTE', 'ADMIN_TESTE', 'GERENCIAL'], group: 'Gerencial' },
    { id: 'admin_preventiva', label: 'Engenharia Clínica', icon: Wrench, roles: ['OPERACIONAL', 'GESTAO', 'ADMIN', 'TESTE', 'ADMIN_TESTE', 'GERENCIAL'], group: 'Gestão' },
    { id: 'admin_entrega_ativa', label: 'Entrega Ativa', icon: Truck, roles: ['OPERACIONAL', 'ADMIN', 'TESTE', 'ADMIN_TESTE', 'GERENCIAL'], group: 'Gestão' },
    { id: 'gestao_plantao', label: 'Gestão do Plantão', icon: ClipboardCheck, roles: ['OPERACIONAL', 'ADMIN', 'GERENCIAL'], group: 'Gestão', testId: 'nav-gestao-plantao' },
    { id: 'dashboard', label: 'Dashboard Geral', icon: LayoutDashboard, roles: ['OPERACIONAL', 'ADMIN', 'TESTE', 'ADMIN_TESTE', 'GERENCIAL'], group: 'Operacional', testId: 'nav-dashboard-operacional' },
    { id: 'estoque', label: 'Estoque Central', icon: Package, roles: ['OPERACIONAL', 'ADMIN', 'TESTE', 'ADMIN_TESTE', 'GERENCIAL'], group: 'Operacional' },
    { id: 'monitor_reserva', label: 'Ventilador Reserva', icon: Activity, roles: ['OPERACIONAL', 'ADMIN', 'TESTE', 'ADMIN_TESTE', 'GERENCIAL'], group: 'Operacional' },
    { id: 'inventario_rapido', label: 'Conferência Diária', icon: ClipboardCheck, roles: ['OPERACIONAL', 'ADMIN', 'TESTE', 'ADMIN_TESTE', 'GERENCIAL'], group: 'Operacional' },
    { id: 'triagem', label: 'Triagem / Devolução', icon: ClipboardList, roles: ['OPERACIONAL', 'ADMIN', 'TESTE', 'ADMIN_TESTE', 'GERENCIAL'], group: 'Operacional', testId: 'nav-triagem' },
    { id: 'manutencao', label: 'Higienização / Limpeza', icon: SprayCan, roles: ['OPERACIONAL', 'ADMIN', 'TESTE', 'ADMIN_TESTE', 'GERENCIAL'], group: 'Operacional', testId: 'nav-expurgo' },
    { id: 'nova_solicitacao', label: 'Nova Solicitação', icon: PlusCircle, roles: ['ASSISTENCIAL', 'ADMIN', 'TESTE', 'ADMIN_TESTE', 'GERENCIAL'], group: 'Assistencial', testId: 'nav-nova-solicitacao' },
    { id: 'meus_pedidos', label: 'Meus Pedidos', icon: List, roles: ['ASSISTENCIAL', 'ADMIN', 'TESTE', 'ADMIN_TESTE', 'GERENCIAL'], group: 'Assistencial', testId: 'nav-meus-pedidos' },
    { id: 'equipamentos_area', label: 'Equipamentos do Setor', icon: MapPin, roles: ['ASSISTENCIAL', 'ADMIN', 'TESTE', 'ADMIN_TESTE', 'GERENCIAL'], group: 'Assistencial' },
    { id: 'admin_users', label: 'Gestão de Utilizadores', icon: User, roles: ['ADMIN', 'GERENCIAL'], group: 'Sistema e Suporte' },
    { id: 'admin_plantonistas', label: 'Autorizações de Plantão', icon: UserPlus, roles: ['GESTAO', 'ADMIN', 'GERENCIAL'], group: 'Sistema e Suporte' },
    { id: 'admin_suporte', label: 'Chamados de Suporte', icon: LifeBuoy, roles: ['ADMIN', 'GESTAO', 'TESTE', 'ADMIN_TESTE', 'GERENCIAL'], group: 'Sistema e Suporte' },
    { id: 'suporte_tecnico', label: 'Suporte Técnico', icon: HelpCircle, roles: ['OPERACIONAL', 'ASSISTENCIAL', 'ADMIN', 'TESTE', 'ADMIN_TESTE', 'GERENCIAL'], group: 'Sistema e Suporte' },
];

export const CHECKLIST_OPTIONS = { "Monitor de Pressão Intracraniana (PIC)": ["Apenas Kit: Módulo + Cabo", "Maleta completa: Monitor + cabo + módulo + cabos + fonte + Suporte"] };

export const TEV_INDICATIONS = {
    'Perioperatório': [
        { group: 'Indicação Absoluta', items: ['Neurocirurgia (NCR)', 'Politrauma'] },
        { group: 'Alto Risco (Requer Caprini > 4)', items: ['Cirurgia ortopédica de grande porte', 'Cirurgia oncológica', 'Contraindicação à profilaxia farmacológica', 'Mobilidade reduzida ou imobilidade prolongada', 'Cirurgia com tempo de duração ≥ 120 minutos'] }
    ],
    'Obstétrica': [
        { group: 'Critério Fixo', items: ['Gestação Múltipla'] },
        { group: 'Intraoperatório (Centro Obstétrico)', items: ['Cirurgia fetal intraútero', 'Cirurgia com previsão de duração > 2 horas', 'Placenta prévia / acretismo', 'Alto risco de perda sanguínea / politransfusão', 'Instabilidade hemodinâmica'] },
        { group: 'Internação / Puerpério', items: ['Escore ≥ 3 associado a contraindicação farmacológica, pausa cirúrgica, ou janela de 12h pré-medicação', 'Escore 2 + Restrição ao leito', 'Escore 2 + Aguardando deambulação (até 8h)'] }
    ]
};

export const EQUIPMENT_ALIASES = {
    'EQUIPAMENTO DE TERAPIA A VACUO': [
        'BOMBA DE TERAPIA A VACUO',
        'BOMBA TERAPIA VACUO',
        'TERAPIA A VACUO',
        'TERAPIA À VÁCUO',
        'EQUIPAMENTO TERAPIA VACUO',
        'VACUO',
        'VÁCUO'
    ]
};
