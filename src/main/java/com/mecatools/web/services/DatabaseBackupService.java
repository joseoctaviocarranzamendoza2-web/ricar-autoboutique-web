package com.mecatools.web.services;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

@Service
public class DatabaseBackupService {

    private static final Logger log = LoggerFactory.getLogger(DatabaseBackupService.class);
    private static final DateTimeFormatter FILE_DATE = DateTimeFormatter.ofPattern("yyyyMMdd-HHmmss");
    private static final Pattern JDBC_URL = Pattern.compile("jdbc:mysql://([^:/]+)(?::(\\d+))?/([^?]+)");

    @Value("${backup.enabled:true}")
    private boolean enabled;

    @Value("${backup.command:mysqldump}")
    private String command;

    @Value("${backup.directory:backups}")
    private String directory;

    @Value("${spring.datasource.url}")
    private String datasourceUrl;

    @Value("${spring.datasource.username}")
    private String username;

    @Value("${spring.datasource.password}")
    private String password;

    @Scheduled(cron = "${backup.cron:0 0 2 * * *}", zone = "${backup.zone:America/Lima}")
    public void createDailyBackup() {
        if (!enabled) {
            log.debug("Backup diario deshabilitado");
            return;
        }

        Matcher matcher = JDBC_URL.matcher(datasourceUrl);
        if (!matcher.find()) {
            log.error("No se pudo crear el backup: URL de MySQL no válida");
            return;
        }

        Path backupDirectory = Paths.get(directory).toAbsolutePath().normalize();
        Path backupFile = backupDirectory.resolve("backup-" + LocalDateTime.now().format(FILE_DATE) + ".sql");

        try {
            Files.createDirectories(backupDirectory);
            ProcessBuilder processBuilder = new ProcessBuilder(command,
                    "--host=" + matcher.group(1),
                    "--port=" + (matcher.group(2) == null ? "3306" : matcher.group(2)),
                    "--user=" + username,
                    "--single-transaction",
                    "--routines",
                    "--events",
                    matcher.group(3));
            processBuilder.environment().put("MYSQL_PWD", password);
            processBuilder.redirectOutput(backupFile.toFile());
            processBuilder.redirectError(ProcessBuilder.Redirect.PIPE);

            Process process = processBuilder.start();
            int exitCode = process.waitFor();
            if (exitCode == 0) {
                log.info("Backup de base de datos creado: {}", backupFile);
            } else {
                Files.deleteIfExists(backupFile);
                String error = new String(process.getErrorStream().readAllBytes()).trim();
                log.error("Falló el backup de base de datos (código {}): {}", exitCode, error);
            }
        } catch (IOException e) {
            log.error("No se pudo ejecutar mysqldump. Verifica que esté instalado y disponible en PATH", e);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            log.error("El backup fue interrumpido", e);
        }
    }
}
