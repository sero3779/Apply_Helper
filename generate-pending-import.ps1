param(
    [string]$InputPath = ".\data\pending\job-postings.json",
    [string]$OutputPath = ".\data\collected\pending-job-postings-import.sql"
)

$supportedEventTypes = @(
    "APPLICATION", "DOCUMENT_RESULT", "WRITTEN_EXAM", "WRITTEN_RESULT",
    "INTERVIEW", "INTERVIEW_RESULT", "FINAL_RESULT"
)

function SqlText([object]$value) {
    if ($null -eq $value -or [string]::IsNullOrWhiteSpace([string]$value)) { return "NULL" }
    return "'" + ([string]$value).Replace("'", "''") + "'"
}

function SqlDate([object]$value) {
    if ($null -eq $value -or [string]::IsNullOrWhiteSpace([string]$value)) { return "NULL" }
    return "DATE " + (SqlText $value)
}

function SqlTime([object]$value) {
    if ($null -eq $value -or [string]::IsNullOrWhiteSpace([string]$value)) { return "NULL" }
    return "TIME " + (SqlText $value)
}

$data = Get-Content -Raw -LiteralPath $InputPath | ConvertFrom-Json
$sql = [System.Text.StringBuilder]::new()
[void]$sql.AppendLine("BEGIN;")
[void]$sql.AppendLine()

$categoryNames = $data.postings.jobCategories.name | Sort-Object -Unique
if ($categoryNames.Count -gt 0) {
    $categoryValues = ($categoryNames | ForEach-Object { "(" + (SqlText $_) + ")" }) -join ",`n    "
    [void]$sql.AppendLine("INSERT INTO job_category (name)")
    [void]$sql.AppendLine("SELECT category.name")
    [void]$sql.AppendLine("FROM (VALUES")
    [void]$sql.AppendLine("    $categoryValues")
    [void]$sql.AppendLine(") AS category(name)")
    [void]$sql.AppendLine("WHERE NOT EXISTS (SELECT 1 FROM job_category existing WHERE lower(existing.name) = lower(category.name));")
    [void]$sql.AppendLine()
}

foreach ($posting in $data.postings) {
    [void]$sql.AppendLine('DO $apply_helper$')
    [void]$sql.AppendLine("DECLARE")
    [void]$sql.AppendLine("    institution_id_value bigint;")
    [void]$sql.AppendLine("    posting_id_value bigint;")
    [void]$sql.AppendLine("BEGIN")

    if ($posting.institutionCode) {
        [void]$sql.AppendLine("    SELECT id INTO institution_id_value FROM institution")
        [void]$sql.AppendLine("     WHERE alio_institution_code = " + (SqlText $posting.institutionCode) + " LIMIT 1;")
        [void]$sql.AppendLine("    IF institution_id_value IS NULL THEN")
        [void]$sql.AppendLine("        RAISE EXCEPTION " + (SqlText ("기관을 찾을 수 없습니다: " + $posting.institutionName)) + ";")
        [void]$sql.AppendLine("    END IF;")
    } else {
        [void]$sql.AppendLine("    SELECT id INTO institution_id_value FROM institution")
        [void]$sql.AppendLine("     WHERE name IN (" + (SqlText $posting.institutionName) + ", '코스콤') ORDER BY id LIMIT 1;")
        [void]$sql.AppendLine("    IF institution_id_value IS NULL THEN")
        [void]$sql.AppendLine("        INSERT INTO institution (name) VALUES (" + (SqlText $posting.institutionName) + ")")
        [void]$sql.AppendLine("        RETURNING id INTO institution_id_value;")
        [void]$sql.AppendLine("    END IF;")
    }

    [void]$sql.AppendLine("    SELECT id INTO posting_id_value FROM job_posting")
    [void]$sql.AppendLine("     WHERE institution_id = institution_id_value AND title = " + (SqlText $posting.title) + " LIMIT 1;")
    [void]$sql.AppendLine("    IF posting_id_value IS NULL THEN")
    $sourceUrl = SqlText $posting.sourceUrl
    [void]$sql.AppendLine("        INSERT INTO job_posting (")
    [void]$sql.AppendLine("            institution_id, title, thumbnail_url, requires_cover_letter,")
    [void]$sql.AppendLine("            published_date, source_url, application_url, view_count")
    [void]$sql.AppendLine("        ) VALUES (")
    [void]$sql.AppendLine("            institution_id_value, " + (SqlText $posting.title) + ", NULL, FALSE,")
    [void]$sql.AppendLine("            " + (SqlDate $posting.publishedDate) + ", $sourceUrl, $sourceUrl, 0")
    [void]$sql.AppendLine("        ) RETURNING id INTO posting_id_value;")
    [void]$sql.AppendLine()
    [void]$sql.AppendLine("        INSERT INTO job_posting_target (job_posting_id, target_type)")
    [void]$sql.AppendLine("        VALUES (posting_id_value, 'GENERAL'), (posting_id_value, 'UNIVERSITY_GRADUATE');")

    if ($posting.jobCategories.Count -gt 0) {
        $categoryRows = foreach ($category in $posting.jobCategories) {
            $count = if ($null -eq $category.recruitmentCount) { "NULL" } else { [string]$category.recruitmentCount }
            "(" + (SqlText $category.name) + ", $count)"
        }
        $joinedRows = $categoryRows -join ",`n                "
        [void]$sql.AppendLine()
        [void]$sql.AppendLine("        INSERT INTO job_posting_job_category (job_posting_id, job_category_id, recruitment_count)")
        [void]$sql.AppendLine("        SELECT posting_id_value, matched.id, category.recruitment_count::integer")
        [void]$sql.AppendLine("        FROM (VALUES")
        [void]$sql.AppendLine("                $joinedRows")
        [void]$sql.AppendLine("        ) AS category(name, recruitment_count)")
        [void]$sql.AppendLine("        CROSS JOIN LATERAL (")
        [void]$sql.AppendLine("            SELECT id FROM job_category WHERE lower(name) = lower(category.name) ORDER BY id LIMIT 1")
        [void]$sql.AppendLine("        ) AS matched;")
    }

    $events = @($posting.recruitmentEvents | Where-Object {
        $_.startDate -and $supportedEventTypes -contains $_.eventType
    })
    if ($events.Count -gt 0) {
        $eventRows = for ($index = 0; $index -lt $events.Count; $index++) {
            $event = $events[$index]
            $stageNumber = switch ($event.eventType) {
                "DOCUMENT_RESULT" { "1" }
                "WRITTEN_EXAM" { "2" }
                "WRITTEN_RESULT" { "2" }
                "INTERVIEW" { "3" }
                "INTERVIEW_RESULT" { "3" }
                "FINAL_RESULT" { "4" }
                default { "NULL" }
            }
            "(posting_id_value, " + (SqlText $event.eventType) + ", $stageNumber, " +
                (SqlText $event.stageName) + ", " + (SqlDate $event.startDate) + ", " +
                (SqlTime $event.startTime) + ", " + (SqlDate $event.endDate) + ", " +
                (SqlTime $event.endTime) + ", " + ($index + 1) + ")"
        }
        $joinedEvents = $eventRows -join ",`n                "
        [void]$sql.AppendLine()
        [void]$sql.AppendLine("        INSERT INTO recruitment_event (")
        [void]$sql.AppendLine("            job_posting_id, event_type, stage_number, stage_name,")
        [void]$sql.AppendLine("            start_date, start_time, end_date, end_time, display_order")
        [void]$sql.AppendLine("        ) VALUES")
        [void]$sql.AppendLine("                $joinedEvents;")
    }

    [void]$sql.AppendLine("        RAISE NOTICE " + (SqlText ("등록 완료: " + $posting.institutionName)) + ";")
    [void]$sql.AppendLine("    ELSE")
    [void]$sql.AppendLine("        RAISE NOTICE " + (SqlText ("이미 등록됨: " + $posting.institutionName)) + ";")
    [void]$sql.AppendLine("    END IF;")
    [void]$sql.AppendLine("END")
    [void]$sql.AppendLine('$apply_helper$;')
    [void]$sql.AppendLine()
}

[void]$sql.AppendLine("COMMIT;")
$sql.ToString() | Set-Content -LiteralPath $OutputPath -Encoding utf8
