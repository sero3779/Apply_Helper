package com.example.apply_helper.collector;

import org.jsoup.Connection;
import org.jsoup.Jsoup;
import org.jsoup.nodes.Document;
import org.jsoup.nodes.Element;
import org.jsoup.select.Elements;

import java.io.IOException;
import java.net.URI;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeFormatterBuilder;
import java.time.temporal.ChronoField;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * ALIO 기관 목록과 신입사원 초임을 CSV로 수집합니다.
 * --jobs 옵션을 주면 기존 JOB-ALIO 공고 수집도 실행할 수 있습니다.
 * DB를 직접 수정하지 않으므로 결과를 확인한 뒤 안전하게 반영할 수 있습니다.
 */
public final class AlioCollector {

    private static final String JOB_ALIO = "https://job.alio.go.kr";
    private static final String ALIO = "https://alio.go.kr";
    private static final String USER_AGENT = "ApplyHelper/1.0 (personal portfolio project)";
    private static final Pattern PAGE_PATTERN = Pattern.compile("goPage\\((\\d+)\\)");
    private static final Pattern DOC_PATH_PATTERN = Pattern.compile("[\"'](/upload/disclosure/[^\"']+/doc\\.html)[\"']");
    private static final Pattern INSTITUTION_PATTERN = Pattern.compile(
            "\\{\\\"apbaId\\\":\\\"([^\\\"]+)\\\",\\\"apbaNa\\\":\\\"((?:\\\\.|[^\\\"])*)\\\"}");
    private static final Pattern YEAR_PATTERN = Pattern.compile("(\\d{4})년");
    private static final long REQUEST_DELAY_MILLIS = 200L;
    private static final DateTimeFormatter SEARCH_DATE = DateTimeFormatter.ofPattern("yyyy.MM.dd");
    private static final DateTimeFormatter FULL_DATE = DateTimeFormatter.ofPattern("yyyy.MM.dd");
    private static final DateTimeFormatter SHORT_DATE = new DateTimeFormatterBuilder()
            .appendValueReduced(ChronoField.YEAR, 2, 2, 2000)
            .appendLiteral('.')
            .appendPattern("MM.dd")
            .toFormatter(Locale.KOREA);

    private AlioCollector() {
    }

    public static void main(String[] args) throws Exception {
        Path outputDirectory = outputDirectory(args);
        Files.createDirectories(outputDirectory);

        if (hasOption(args, "--jobs")) {
            collectJobs(outputDirectory);
            return;
        }

        int limit = intOption(args, "--limit=", Integer.MAX_VALUE);
        List<InstitutionData> allInstitutions = collectInstitutions();
        List<InstitutionData> institutions = allInstitutions.stream().limit(limit).toList();
        List<SalaryData> salaries = new ArrayList<>();
        List<SalaryFailure> failures = new ArrayList<>();

        writeInstitutions(outputDirectory.resolve("alio-institutions.csv"), allInstitutions);
        System.out.printf("ALIO 기관 %d개를 확인했습니다. 연봉 수집을 시작합니다.%n", allInstitutions.size());

        for (int index = 0; index < institutions.size(); index++) {
            InstitutionData institution = institutions.get(index);
            try {
                salaries.add(collectSalary(institution.apbaId(), institution.institutionName()));
            } catch (Exception exception) {
                failures.add(new SalaryFailure(
                        institution.apbaId(), institution.institutionName(), exception.getMessage()));
            }

            if ((index + 1) % 10 == 0 || index + 1 == institutions.size()) {
                System.out.printf("연봉 수집 진행: %d/%d (성공 %d, 확인 필요 %d)%n",
                        index + 1, institutions.size(), salaries.size(), failures.size());
            }
        }

        Path salaryCsv = outputDirectory.resolve("alio-salaries.csv");
        Path failureCsv = outputDirectory.resolve("alio-salary-failures.csv");
        writeSalaries(salaryCsv, salaries);
        writeSalaryFailures(failureCsv, failures);

        System.out.printf("기관 목록: %s%n", outputDirectory.resolve("alio-institutions.csv").toAbsolutePath());
        System.out.printf("연봉 %d건: %s%n", salaries.size(), salaryCsv.toAbsolutePath());
        System.out.printf("확인 필요 %d건: %s%n", failures.size(), failureCsv.toAbsolutePath());
    }

    private static void collectJobs(Path outputDirectory) throws Exception {

        LocalDate today = LocalDate.now(ZoneId.of("Asia/Seoul"));
        List<Listing> listings = collectCurrentItListings(today.minusMonths(2), today);
        List<JobPostingData> postings = new ArrayList<>();
        Map<String, SalaryData> salaries = new LinkedHashMap<>();

        for (Listing listing : listings) {
            try {
                JobPostingData posting = collectJobPosting(listing);
                if (!isTargetPosting(posting)) {
                    continue;
                }

                postings.add(posting);
                if (!posting.apbaId().isBlank() && !salaries.containsKey(posting.apbaId())) {
                    salaries.put(posting.apbaId(), collectSalary(posting.apbaId(), posting.institutionName()));
                }
            } catch (Exception exception) {
                System.err.printf("공고 수집 실패: idx=%s, %s%n", listing.idx(), exception.getMessage());
            }
        }

        Path postingCsv = outputDirectory.resolve("alio-job-postings.csv");
        Path salaryCsv = outputDirectory.resolve("alio-salaries.csv");
        writeJobPostings(postingCsv, postings);
        writeSalaries(salaryCsv, salaries.values());

        System.out.printf("공고 %d건: %s%n", postings.size(), postingCsv.toAbsolutePath());
        System.out.printf("기관 연봉 %d건: %s%n", salaries.size(), salaryCsv.toAbsolutePath());
    }

    private static List<InstitutionData> collectInstitutions() throws IOException {
        Document document = get(ALIO + "/organ/organDisclosureList.do");
        Element input = document.selectFirst("input#apbaList");
        if (input == null) {
            throw new IllegalStateException("ALIO 기관 목록을 찾지 못했습니다.");
        }

        List<InstitutionData> institutions = new ArrayList<>();
        Matcher matcher = INSTITUTION_PATTERN.matcher(input.attr("value"));
        while (matcher.find()) {
            institutions.add(new InstitutionData(matcher.group(1), unescapeJson(matcher.group(2))));
        }
        if (institutions.isEmpty()) {
            throw new IllegalStateException("ALIO 기관 코드를 읽지 못했습니다.");
        }
        return institutions;
    }

    private static List<Listing> collectCurrentItListings(LocalDate from, LocalDate to) throws IOException {
        Document firstPage = searchJobAlio(from, to, 1);
        int lastPage = findLastPage(firstPage);
        List<Listing> result = new ArrayList<>(parseListings(firstPage));

        for (int page = 2; page <= lastPage; page++) {
            result.addAll(parseListings(searchJobAlio(from, to, page)));
        }
        return result;
    }

    private static Document searchJobAlio(LocalDate from, LocalDate to, int page) throws IOException {
        return Jsoup.connect(JOB_ALIO + "/recruit.do")
                .userAgent(USER_AGENT)
                .timeout(20_000)
                .data("pageNo", String.valueOf(page))
                .data("s_date", SEARCH_DATE.format(from))
                .data("e_date", SEARCH_DATE.format(to))
                .data("detail_code", "R600020") // 정보통신
                .data("work_type", "R1010")     // 정규직
                .data("career", "R2010")        // 신입
                .data("ing", "2")               // 진행 중
                .data("order", "REG_DATE")
                .method(Connection.Method.POST)
                .execute()
                .parse();
    }

    private static int findLastPage(Document document) {
        int lastPage = 1;
        for (Element link : document.select("a[onclick*=goPage]")) {
            Matcher matcher = PAGE_PATTERN.matcher(link.attr("onclick"));
            if (matcher.find()) {
                lastPage = Math.max(lastPage, Integer.parseInt(matcher.group(1)));
            }
        }
        return lastPage;
    }

    private static List<Listing> parseListings(Document document) {
        List<Listing> result = new ArrayList<>();
        for (Element row : document.select("table.tbl.type_03 tbody tr")) {
            Elements cells = row.select("td");
            Element idxInput = row.selectFirst("input[name=idxs]");
            Element titleLink = cells.size() >= 3 ? cells.get(2).selectFirst("a[href*=recruitview]") : null;
            if (cells.size() < 9 || idxInput == null || titleLink == null) {
                continue;
            }
            result.add(new Listing(
                    idxInput.attr("value").trim(),
                    titleLink.text().trim(),
                    cells.get(3).text().trim(),
                    cells.get(4).text().trim(),
                    cells.get(5).text().trim(),
                    cells.get(6).text().trim(),
                    firstDate(cells.get(7).text()),
                    cells.get(8).text().trim()
            ));
        }
        return result;
    }

    private static JobPostingData collectJobPosting(Listing listing) throws IOException {
        String jobAlioUrl = JOB_ALIO + "/recruitview.do?idx=" + listing.idx();
        Document document = get(jobAlioUrl);
        String salaryUrl = attribute(document.selectFirst(".moneyInfo a[href*=itemReportTerm]"), "abs:href");
        String apbaId = queryParameter(salaryUrl, "apbaId");
        String disclosureNo = apbaId.isBlank() ? "" : findDisclosureNo(apbaId, listing.idx());
        String alioUrl = disclosureNo.isBlank() ? "" : buildAlioPostingUrl(disclosureNo, apbaId, listing.idx());
        DateRange applicationPeriod = parseDateRange(readDetailValue(document, "채용기간"));

        return new JobPostingData(
                disclosureNo,
                apbaId,
                listing.idx(),
                text(document.selectFirst(".topInfo h2"), listing.institutionName()),
                text(document.selectFirst(".topInfo .titleH2"), listing.title()),
                readDetailValue(document, "표준직무(NCS)"),
                readDetailValue(document, "고용형태"),
                readDetailValue(document, "채용구분"),
                number(readDetailValue(document, "채용인원")),
                applicationPeriod.start(),
                applicationPeriod.end(),
                parseFullDate(readDetailValue(document, "등록일")),
                alioUrl,
                jobAlioUrl,
                attribute(document.selectFirst(".infoRegister .infoLink a[href]"), "abs:href")
        );
    }

    private static boolean isTargetPosting(JobPostingData posting) {
        return posting.employmentType().contains("정규직")
                && posting.recruitmentType().contains("신입")
                && posting.ncs().contains("정보통신");
    }

    private static String findDisclosureNo(String apbaId, String idx) throws IOException {
        String requestBody = """
                {"pageNo":1,"apbaId":"%s","apbaType":"","reportFormRootNo":"B1020",\
                "search_word":"","search_flag":"","bid_type":"","enfc_istt":""}
                """.formatted(json(apbaId)).replace("\\\n", "");

        String response = Jsoup.connect(ALIO + "/item/itemReportListSusi.json")
                .userAgent(USER_AGENT)
                .referrer(ALIO + "/item/itemOrganList.do?apbaId=" + apbaId + "&reportFormRootNo=B1020")
                .header("Content-Type", "application/json;charset=UTF-8")
                .requestBody(requestBody)
                .ignoreContentType(true)
                .timeout(20_000)
                .method(Connection.Method.POST)
                .execute()
                .body();

        Pattern pattern = Pattern.compile("\\{[^{}]*\"disclosureNo\":\"([^\"]+)\"[^{}]*\"idx\":\""
                + Pattern.quote(idx) + "\"[^{}]*}");
        Matcher matcher = pattern.matcher(response);
        return matcher.find() ? matcher.group(1) : "";
    }

    private static String buildAlioPostingUrl(String disclosureNo, String apbaId, String idx) {
        return ALIO + "/item/itemBoardB1020.do?disclosureNo=" + disclosureNo
                + "&apbaId=" + apbaId
                + "&nowcode=B1020&reportFormNo=B1020"
                + "&table_name=TTB_RECRUIT&idx_name=IDX&idx=" + idx
                + "&reportGbn=N&bid_type=null";
    }

    private static SalaryData collectSalary(String apbaId, String institutionName) throws IOException {
        String sourceUrl = ALIO + "/item/itemReportTerm.do?apbaId=" + apbaId
                + "&reportFormRootNo=2060&disclosureNo=";
        Document landing = get(sourceUrl);
        Matcher matcher = DOC_PATH_PATTERN.matcher(landing.html());
        if (!matcher.find()) {
            throw new IllegalStateException("연봉 보고서 HTML 주소를 찾지 못했습니다.");
        }

        Document report = get(ALIO + matcher.group(1));
        Element table = findStartingSalaryTable(report);
        Elements headers = table.select("thead th");
        if (headers.size() < 2) {
            throw new IllegalStateException("신입사원 초임 표의 연도 열을 찾지 못했습니다.");
        }

        int latestColumn = headers.size() - 1;
        String period = headers.get(latestColumn).text().trim();
        Matcher yearMatcher = YEAR_PATTERN.matcher(period);
        if (!yearMatcher.find()) {
            throw new IllegalStateException("신입사원 초임 기준연도를 찾지 못했습니다.");
        }

        Map<String, Long> values = new LinkedHashMap<>();
        for (Element row : table.select("tbody tr")) {
            Elements cells = row.select("td");
            if (cells.size() <= latestColumn) {
                continue;
            }
            values.put(cells.getFirst().text().trim(), money(cells.get(latestColumn).text()));
        }

        long baseSalary = required(values, "기본급");
        long fixedAllowance = required(values, "고정수당");
        long totalStartingSalary = required(values, "합계");
        if (totalStartingSalary <= 0) {
            throw new IllegalStateException("ALIO에 신입사원 초임 금액이 없습니다.");
        }
        return new SalaryData(
                apbaId,
                institutionName,
                Integer.parseInt(yearMatcher.group(1)),
                period.contains("예산") ? "예산" : "결산",
                baseSalary,
                fixedAllowance,
                required(values, "실적수당"),
                required(values, "급여성 복리후생비"),
                required(values, "성과상여금"),
                required(values, "(경영평가 성과급)"),
                required(values, "기타"),
                totalStartingSalary,
                baseSalary + fixedAllowance,
                sourceUrl,
                LocalDate.now(ZoneId.of("Asia/Seoul"))
        );
    }

    private static Element findStartingSalaryTable(Document report) {
        Element heading = report.select("a.toc").stream()
                .filter(element -> element.text().contains("신입사원 초임"))
                .findFirst()
                .orElseThrow(() -> new IllegalStateException("신입사원 초임 영역을 찾지 못했습니다."));

        for (Element element = heading.parent().nextElementSibling(); element != null; element = element.nextElementSibling()) {
            if (!element.is("table[border=1]")) {
                continue;
            }
            String headerText = element.select("thead th").text();
            if (headerText.startsWith("구분") && element.text().contains("기본급") && element.text().contains("합계")) {
                return element;
            }
        }
        throw new IllegalStateException("신입사원 초임 표를 찾지 못했습니다.");
    }

    private static String readDetailValue(Document document, String label) {
        for (Element header : document.select(".detailTxt th")) {
            if (header.text().trim().equals(label)) {
                Element value = header.nextElementSibling();
                return value == null ? "" : value.text().trim();
            }
        }
        return "";
    }

    private static Document get(String url) throws IOException {
        pause();
        return Jsoup.connect(url)
                .userAgent(USER_AGENT)
                .timeout(20_000)
                .get();
    }

    private static void pause() throws IOException {
        try {
            Thread.sleep(REQUEST_DELAY_MILLIS);
        } catch (InterruptedException exception) {
            Thread.currentThread().interrupt();
            throw new IOException("수집 대기가 중단되었습니다.", exception);
        }
    }

    private static Path outputDirectory(String[] args) {
        for (String arg : args) {
            if (!arg.startsWith("--")) {
                return Path.of(arg);
            }
        }
        return Path.of("data", "collected");
    }

    private static boolean hasOption(String[] args, String option) {
        for (String arg : args) {
            if (arg.equals(option)) {
                return true;
            }
        }
        return false;
    }

    private static int intOption(String[] args, String prefix, int defaultValue) {
        for (String arg : args) {
            if (arg.startsWith(prefix)) {
                return Integer.parseInt(arg.substring(prefix.length()));
            }
        }
        return defaultValue;
    }

    private static String unescapeJson(String value) {
        return value.replace("\\\"", "\"").replace("\\\\", "\\");
    }

    private static DateRange parseDateRange(String value) {
        String[] dates = value.split("~");
        if (dates.length != 2) {
            return new DateRange(null, null);
        }
        return new DateRange(parseShortDate(dates[0]), parseShortDate(dates[1]));
    }

    private static LocalDate parseShortDate(String value) {
        try {
            return LocalDate.parse(value.trim(), SHORT_DATE);
        } catch (Exception ignored) {
            return null;
        }
    }

    private static LocalDate parseFullDate(String value) {
        try {
            return LocalDate.parse(value.trim(), FULL_DATE);
        } catch (Exception ignored) {
            return null;
        }
    }

    private static String firstDate(String value) {
        Matcher matcher = Pattern.compile("\\d{2}\\.\\d{2}\\.\\d{2}").matcher(value);
        return matcher.find() ? matcher.group() : "";
    }

    private static int number(String value) {
        String digits = value.replaceAll("[^0-9]", "");
        return digits.isBlank() ? 0 : Integer.parseInt(digits);
    }

    private static long money(String value) {
        String digits = value.replaceAll("[^0-9-]", "");
        if (digits.isBlank() || digits.equals("-")) {
            return 0L;
        }
        return Long.parseLong(digits) * 1_000L;
    }

    private static long required(Map<String, Long> values, String name) {
        Long value = values.get(name);
        if (value == null) {
            throw new IllegalStateException("연봉 항목을 찾지 못했습니다: " + name);
        }
        return value;
    }

    private static String queryParameter(String url, String name) {
        if (url == null || url.isBlank()) {
            return "";
        }
        String query = URI.create(url).getRawQuery();
        if (query == null) {
            return "";
        }
        for (String parameter : query.split("&")) {
            String[] pair = parameter.split("=", 2);
            if (pair.length == 2 && URLDecoder.decode(pair[0], StandardCharsets.UTF_8).equals(name)) {
                return URLDecoder.decode(pair[1], StandardCharsets.UTF_8);
            }
        }
        return "";
    }

    private static String text(Element element, String defaultValue) {
        return element == null ? defaultValue : element.text().trim();
    }

    private static String attribute(Element element, String name) {
        return element == null ? "" : element.attr(name).trim();
    }

    private static String json(String value) {
        return value.replace("\\", "\\\\").replace("\"", "\\\"");
    }

    private static void writeJobPostings(Path path, List<JobPostingData> rows) throws IOException {
        List<String> lines = new ArrayList<>();
        lines.add("alioDisclosureNo,alioInstitutionCode,jobAlioIdx,institutionName,title,ncs,employmentType,recruitmentType,recruitmentCount,applicationStartDate,applicationEndDate,publishedDate,alioUrl,jobAlioUrl,originalUrl");
        for (JobPostingData row : rows) {
            lines.add(csv(
                    row.disclosureNo(), row.apbaId(), row.idx(), row.institutionName(), row.title(), row.ncs(),
                    row.employmentType(), row.recruitmentType(), row.recruitmentCount(), row.applicationStartDate(),
                    row.applicationEndDate(), row.publishedDate(), row.alioUrl(), row.jobAlioUrl(), row.originalUrl()
            ));
        }
        writeCsv(path, lines);
    }

    private static void writeSalaries(Path path, Iterable<SalaryData> rows) throws IOException {
        List<String> lines = new ArrayList<>();
        lines.add("alioInstitutionCode,institutionName,baseYear,basis,baseSalary,fixedAllowance,performanceAllowance,welfareBenefit,performanceBonus,managementEvaluationBonus,other,totalStartingSalary,realStartingSalary,sourceUrl,collectedAt");
        for (SalaryData row : rows) {
            lines.add(csv(
                    row.apbaId(), row.institutionName(), row.baseYear(), row.basis(), row.baseSalary(),
                    row.fixedAllowance(), row.performanceAllowance(), row.welfareBenefit(), row.performanceBonus(),
                    row.managementEvaluationBonus(), row.other(), row.totalStartingSalary(), row.realStartingSalary(),
                    row.sourceUrl(), row.collectedAt()
            ));
        }
        writeCsv(path, lines);
    }

    private static void writeInstitutions(Path path, Iterable<InstitutionData> rows) throws IOException {
        List<String> lines = new ArrayList<>();
        lines.add("alioInstitutionCode,institutionName");
        for (InstitutionData row : rows) {
            lines.add(csv(row.apbaId(), row.institutionName()));
        }
        writeCsv(path, lines);
    }

    private static void writeSalaryFailures(Path path, Iterable<SalaryFailure> rows) throws IOException {
        List<String> lines = new ArrayList<>();
        lines.add("alioInstitutionCode,institutionName,reason");
        for (SalaryFailure row : rows) {
            lines.add(csv(row.apbaId(), row.institutionName(), row.reason()));
        }
        writeCsv(path, lines);
    }

    private static void writeCsv(Path path, List<String> lines) throws IOException {
        Files.writeString(path, "\uFEFF" + String.join(System.lineSeparator(), lines) + System.lineSeparator(), StandardCharsets.UTF_8);
    }

    private static String csv(Object... values) {
        List<String> escaped = new ArrayList<>(values.length);
        for (Object value : values) {
            String text = value == null ? "" : value.toString();
            escaped.add("\"" + text.replace("\"", "\"\"") + "\"");
        }
        return String.join(",", escaped);
    }

    private record Listing(
            String idx,
            String title,
            String institutionName,
            String location,
            String employmentType,
            String publishedDate,
            String deadline,
            String status
    ) {
    }

    private record DateRange(LocalDate start, LocalDate end) {
    }

    private record InstitutionData(String apbaId, String institutionName) {
    }

    private record SalaryFailure(String apbaId, String institutionName, String reason) {
    }

    private record JobPostingData(
            String disclosureNo,
            String apbaId,
            String idx,
            String institutionName,
            String title,
            String ncs,
            String employmentType,
            String recruitmentType,
            int recruitmentCount,
            LocalDate applicationStartDate,
            LocalDate applicationEndDate,
            LocalDate publishedDate,
            String alioUrl,
            String jobAlioUrl,
            String originalUrl
    ) {
    }

    private record SalaryData(
            String apbaId,
            String institutionName,
            int baseYear,
            String basis,
            long baseSalary,
            long fixedAllowance,
            long performanceAllowance,
            long welfareBenefit,
            long performanceBonus,
            long managementEvaluationBonus,
            long other,
            long totalStartingSalary,
            long realStartingSalary,
            String sourceUrl,
            LocalDate collectedAt
    ) {
    }
}
