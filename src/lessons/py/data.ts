/** Os mesmos dez apartamentos das aulas, prontos para colar no Python. */
export const NP_DATA = `area  = np.array([35, 42, 50, 58, 65, 72, 80, 90, 100, 115])          # m²
preco = np.array([387, 396, 518, 562, 673, 682, 786, 828, 982, 1090])  # R$ mil`;

export const DF_DATA = `df = pd.DataFrame({
    "area":    [35, 42, 50, 58, 65, 72, 80, 90, 100, 115],
    "quartos": [1, 1, 2, 2, 2, 3, 3, 3, 3, 4],
    "metro":   [300, 900, 450, 1200, 200, 1500, 600, 2000, 350, 800],
    "preco":   [387, 396, 518, 562, 673, 682, 786, 828, 982, 1090],
})`;

export const SCALED_DATA = `# área em centenas de m² e preço em R$ milhões: números amigáveis
x = np.array([35, 42, 50, 58, 65, 72, 80, 90, 100, 115]) / 100
y = np.array([387, 396, 518, 562, 673, 682, 786, 828, 982, 1090]) / 1000
b = 0.0501  # travado no melhor valor; só w vai mudar`;
