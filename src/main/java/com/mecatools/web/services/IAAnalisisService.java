package com.mecatools.web.services;

import com.mecatools.web.dto.IAAnalisisDTO;
import com.mecatools.web.models.*;
import com.mecatools.web.repositories.*;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.*;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class IAAnalisisService {
    private final CompraRepository compras;
    private final ProductoRepository productos;
    private final ServicioRepository servicios;
    private final UsuarioRepository usuarios;
    private final CitaRepository citas;

    public IAAnalisisService(CompraRepository compras, ProductoRepository productos, ServicioRepository servicios,
            UsuarioRepository usuarios, CitaRepository citas) {
        this.compras = compras;
        this.productos = productos;
        this.servicios = servicios;
        this.usuarios = usuarios;
        this.citas = citas;
    }

    @Transactional(readOnly = true)
    public IAAnalisisDTO preparar(String pregunta) {
        String q = pregunta.toLowerCase(Locale.ROOT);
        List<Compra> all = compras.findAll();
        YearMonth actual = YearMonth.now();
        YearMonth anterior = actual.minusMonths(1);
        double totalActual = all.stream().filter(c -> mes(c.getFecha()).equals(actual)).mapToDouble(Compra::getTotal)
                .sum();
        double totalAnterior = all.stream().filter(c -> mes(c.getFecha()).equals(anterior))
                .mapToDouble(Compra::getTotal).sum();
        List<IAAnalisisDTO.Kpi> kpis = new ArrayList<>();
        List<IAAnalisisDTO.Grafico> graficos = new ArrayList<>();
        List<Map<String, Object>> tabla = new ArrayList<>();
        List<String> obs = new ArrayList<>(), rec = new ArrayList<>(), warn = new ArrayList<>();
        String titulo = "Análisis del negocio";
        String descripcion;

        if (q.contains("invent") || q.contains("stock") || q.contains("agot")) {
            titulo = "Inventario y reposición";
            List<Object[]> bajos = productos.findProductosConStockBajo();
            kpis.add(new IAAnalisisDTO.Kpi("Productos registrados", String.valueOf(productos.count()), "unidades",
                    null));
            kpis.add(new IAAnalisisDTO.Kpi("Stock bajo", String.valueOf(bajos.size()), "productos", null));
            tabla.addAll(bajos.stream().map(p -> Map.<String, Object>of("producto", p[0], "stock", p[1], "precio", p[2])).toList());
            descripcion = bajos.isEmpty() ? "No se identificaron productos con stock igual o menor a 5 unidades."
                    : "Se identificaron productos que requieren revisión de reposición.";
            if (!bajos.isEmpty())
                rec.add("Revisar la reposición de: "
                        + bajos.stream().limit(3).map(p -> String.valueOf(p[0])).collect(Collectors.joining(", ")) + ".");
            graficos.add(new IAAnalisisDTO.Grafico("bar", "Stock actual por producto",
                    bajos.stream().map(p -> String.valueOf(p[0])).toList(),
                    List.of(new IAAnalisisDTO.Serie("Stock", bajos.stream().map(p -> (Number) p[1]).toList())),
                    "unidades", actual.toString()));
        } else if (q.contains("cliente") || q.contains("compran") || q.contains("cartera")) {
            titulo = "Comportamiento de clientes";
            long nuevos = usuarios.findAll().stream().filter(
                    u -> actual.equals(YearMonth.from(Optional.ofNullable(u.getFechaRegistro()).orElse(LocalDate.MIN))))
                    .count();
            long recurrentes = all.stream()
                    .collect(Collectors.groupingBy(c -> c.getUsuario().getId(), Collectors.counting())).values()
                    .stream().filter(n -> n > 1).count();
            kpis.add(new IAAnalisisDTO.Kpi("Clientes nuevos", String.valueOf(nuevos), "este mes", null));
            kpis.add(new IAAnalisisDTO.Kpi("Clientes recurrentes", String.valueOf(recurrentes), "con más de una compra",
                    null));
            descripcion = "El análisis usa la fecha de registro y las compras almacenadas; no se infiere actividad fuera del sistema.";
            warn.add(
                    "La inactividad solo puede medirse con las compras registradas; no existe un campo de última interacción.");
        } else if (q.contains("producto") || q.contains("rentab") || q.contains("gananc") || q.contains("margen")) {
            titulo = "Productos y rentabilidad";
            Map<String, Integer> vendidos = new LinkedHashMap<>();
            all.stream().flatMap(c -> c.getDetalles().stream()).forEach(d -> {
                if (d.getProducto() != null) vendidos.merge(d.getProducto().getNombre(), d.getCantidad(), Integer::sum);
            });
            kpis.add(new IAAnalisisDTO.Kpi("Productos vendidos", String.valueOf(vendidos.size()), "productos", null));
            vendidos.entrySet().stream().sorted(Map.Entry.<String, Integer>comparingByValue().reversed()).limit(5)
                    .forEach(e -> { Map<String, Object> row = new LinkedHashMap<>(); row.put("producto", e.getKey()); row.put("unidades", e.getValue()); tabla.add(row); });
            descripcion = "Puedo comparar precios y disponibilidad, pero no calcular rentabilidad real porque no existen costos de compra registrados.";
            warn.add("La rentabilidad requiere costos; el precio de venta por sí solo no representa ganancia.");
            rec.add("Registra el costo de cada producto para calcular margen y rentabilidad con precisión.");
        } else if (q.contains("servicio") || q.contains("cita") || q.contains("operativ")) {
            titulo = "Servicios y actividad operativa";
            Map<String, Long> porServicio = citas.findAll().stream().filter(c -> c.getServicio() != null)
                    .collect(Collectors.groupingBy(c -> c.getServicio().getNombre(), Collectors.counting()));
            porServicio.forEach((nombre, cantidad) -> tabla.add(Map.of("servicio", nombre, "citas", cantidad)));
            kpis.add(new IAAnalisisDTO.Kpi("Citas registradas", String.valueOf(citas.count()), "citas", null));
            kpis.add(new IAAnalisisDTO.Kpi("Servicios catalogados", String.valueOf(servicios.count()), "servicios",
                    null));
            descripcion = "La actividad operativa se mide con las citas registradas y su servicio asociado.";
            warn.add(
                    "No existe un costo por servicio ni un vínculo de ingresos en las entidades actuales; no se calcula rentabilidad.");
        } else if (q.contains("proyecc") || q.contains("futuro") || q.contains("próxim") || q.contains("proxim")
                || (q.contains("venta") && q.contains("meses"))) {
            int mesesProyectados = mesesSolicitados(q);
            if (mesesProyectados == 0) {
                titulo = "Proyección de ventas";
                descripcion = "Para preparar la proyección necesito saber cuántos meses deseas estimar.";
                warn.add("Indica un periodo, por ejemplo: proyección a 2 meses o ventas para los próximos 12 meses.");
            } else {
            titulo = "Proyección de ventas a " + mesesProyectados + " meses";
            double base = totalActual > 0 ? totalActual : totalAnterior;
            double crecimiento = totalAnterior > 0 ? (totalActual - totalAnterior) / totalAnterior : 0;
            if (crecimiento < -0.5 || crecimiento > 0.5) crecimiento = 0;
            List<String> periodos = new ArrayList<>();
            List<Number> valores = new ArrayList<>();
            YearMonth periodo = actual;
            for (int i = 1; i <= mesesProyectados; i++) {
                periodo = periodo.plusMonths(1);
                double estimado = base * Math.pow(1 + crecimiento, i);
                periodos.add(periodo.toString());
                valores.add(estimado);
                if (i == 1 || i == mesesProyectados) {
                    kpis.add(new IAAnalisisDTO.Kpi("Estimación " + periodo, String.format(Locale.US, "%.2f", estimado), "S/", null));
                }
            }
            graficos.add(new IAAnalisisDTO.Grafico("line", "Proyección de ingresos", periodos,
                    List.of(new IAAnalisisDTO.Serie("Ventas estimadas", valores)), "S/", periodos.get(periodos.size() - 1)));
            descripcion = "Estimación de ventas para los próximos " + mesesProyectados + " meses, calculada a partir de la venta del mes actual y la variación frente al mes anterior.";
            warn.add("Es una proyección orientativa; no considera estacionalidad, campañas ni cambios en los costos.");
            rec.add("Actualiza la proyección cada mes con las ventas reales para mejorar su precisión.");
            }
        } else if (q.contains("venta") || q.contains("ventas") || q.contains("ingreso")
                || q.contains("ingresos") || q.contains("factur") || q.contains("compra")
                || q.contains("compras") || q.contains("dinero") || q.contains("recaud")) {
            titulo = "Ventas y evolución";
            double variacion = totalAnterior == 0 ? 0 : ((totalActual - totalAnterior) / totalAnterior) * 100;
            kpis.add(new IAAnalisisDTO.Kpi("Ventas del mes", String.format(Locale.US, "%.2f", totalActual), "S/",
                    String.format(Locale.US, "%.1f%%", variacion)));
            kpis.add(new IAAnalisisDTO.Kpi("Ventas mes anterior", String.format(Locale.US, "%.2f", totalAnterior), "S/",
                    null));
            kpis.add(new IAAnalisisDTO.Kpi("Compras registradas", String.valueOf(all.size()), "operaciones", null));
            descripcion = "Los ingresos corresponden al campo total de las compras registradas en el periodo.";
            graficos.add(new IAAnalisisDTO.Grafico("line", "Ingresos comparativos",
                    List.of(anterior.toString(), actual.toString()),
                    List.of(new IAAnalisisDTO.Serie("Ingresos", List.of(totalAnterior, totalActual))), "S/",
                    actual.toString()));
            if (q.contains("rentab") || q.contains("gananc") || q.contains("margen"))
                warn.add(
                        "No hay costos registrados en Producto, Servicio ni DetalleCompra; no es posible calcular ganancia o margen reales.");
            rec.add(variacion >= 0 ? "Mantener seguimiento del crecimiento y validar la tendencia con más periodos."
                    : "Revisar las causas de la disminución comparando productos y clientes.");
        } else {

            titulo = "Consulta fuera del contexto disponible";
            descripcion = "La consulta no corresponde a los indicadores empresariales que RICAR puede analizar.";
            warn.add("No se encontraron datos o un indicador relacionado con la pregunta.");
        }
        if (all.isEmpty())
            warn.add("No existen compras registradas para calcular ventas históricas.");
        return new IAAnalisisDTO(null, pregunta, null, titulo, descripcion, actual.toString(), kpis, graficos, tabla,
                obs, rec, warn);
    }

    private int mesesSolicitados(String pregunta) {
        java.util.regex.Matcher matcher = java.util.regex.Pattern.compile("(\\d+)\\s*mes").matcher(pregunta);
        if (matcher.find()) {
            try { return Integer.parseInt(matcher.group(1)); }
            catch (NumberFormatException ignored) { }
        }
        String[] numeros = {"cero", "uno", "dos", "tres", "cuatro", "cinco", "seis", "siete", "ocho", "nueve", "diez", "once", "doce"};
        for (int i = 1; i < numeros.length; i++) if (pregunta.contains(numeros[i] + " mes")) return i;
        return 0;
    }

    private YearMonth mes(String value) {
        if (value == null)
            return YearMonth.of(1900, 1);
        for (DateTimeFormatter f : List.of(DateTimeFormatter.ISO_DATE, DateTimeFormatter.ofPattern("dd/MM/yyyy"))) {
            try {
                return YearMonth.from(LocalDate.parse(value, f));
            } catch (DateTimeParseException ignored) {
            }
        }
        try {
            return YearMonth.parse(value.substring(0, 7));
        } catch (RuntimeException ignored) {
            return YearMonth.of(1900, 1);
        }
    }
}
