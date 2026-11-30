# The setup page and the Debian copyright file show plain text. The license
# sets the example notice apart as a quote and the liability clause in bold
# italics, so those marks stay.
function ConvertTo-PlainLicense([string]$Path) {
    Get-Content -LiteralPath $Path -Encoding UTF8 -ErrorAction Stop |
        ForEach-Object {
            $_ -replace '^#+\s+', '' `
                -replace '<(https?://[^>]+)>', '$1' `
                -replace '\[([^\]]+)\]\([^)]+\)', '$1' `
                -replace '(?<!\*)\*\*(?!\*)([^*]+)\*\*(?!\*)', '$1' `
                -replace '`([^`]+)`', '$1'
        }
}

function Write-PlainLicense([string]$Path, [string]$Destination,
        [string]$LineEnding) {
    $text = ((ConvertTo-PlainLicense $Path) -join $LineEnding) + $LineEnding
    $noByteOrderMark = New-Object System.Text.UTF8Encoding $false
    [System.IO.File]::WriteAllText($Destination, $text, $noByteOrderMark)
}
