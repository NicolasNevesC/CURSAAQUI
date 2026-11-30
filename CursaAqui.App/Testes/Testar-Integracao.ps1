<#
 Teste de fumaça da integração Desktop <-> CursaAqui-API (rodar no Windows, PowerShell 5.1+).
 Uso (somente leitura):   .\Testar-Integracao.ps1 -Email admin@cursaaqui.com
 Uso (grava dados teste): .\Testar-Integracao.ps1 -Email admin@cursaaqui.com -Gravar
 Com -Gravar cria 1 atendimento e 1 curso "TESTE-INTEGRACAO" e confere se persistiram.
 A API não tem DELETE para esses recursos: o curso de teste é deixado INATIVO e o atendimento CANCELADO.
#>
param(
  [string]$BaseUrl = "https://cursaaqui-api-guile-gzbyahekb0a3hacg.canadacentral-01.azurewebsites.net",
  [Parameter(Mandatory)][string]$Email,
  [switch]$Gravar
)
$ErrorActionPreference = "Stop"
$senha = Read-Host "Senha" -AsSecureString
$plain = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($senha))
$ok = 0; $falhas = 0
function Teste($nome, [scriptblock]$bloco) {
  try { $r = & $bloco; Write-Host "[OK]    $nome" -ForegroundColor Green; $script:ok++; $r }
  catch { Write-Host "[FALHA] $nome -> $($_.Exception.Message)" -ForegroundColor Red; $script:falhas++ }
}
function Api($metodo, $rota, $corpo = $null) {
  $p = @{ Method = $metodo; Uri = "$BaseUrl/$rota"; Headers = $script:h; TimeoutSec = 90 }
  if ($corpo) { $p.Body = ($corpo | ConvertTo-Json -Depth 5); $p.ContentType = "application/json" }
  Invoke-RestMethod @p
}
$h = @{}
$login = Teste "POST api/auth/login" { Invoke-RestMethod -Method Post -Uri "$BaseUrl/api/auth/login" -ContentType "application/json" -Body (@{ email = $Email; senha = $plain } | ConvertTo-Json) -TimeoutSec 90 }
if (-not $login) { Write-Host "Sem login, abortando."; exit 1 }
$h = @{ Authorization = "Bearer $($login.token)" }
Write-Host "Perfil: $($login.usuario.perfil)"
$adm = $login.usuario.perfil -eq "Administrador"

Teste "GET api/auth/permissoes" { Api Get "api/auth/permissoes" } | Out-Null
foreach ($rota in "api/alunos","api/cursos","api/matriculas","api/atendimentos","api/professores","api/parametros","api/relatorios/matriculados","api/relatorios/atendimentos","api/relatorios/pendencias") {
  $d = Teste "GET $rota" { Api Get $rota }
  if ($d -is [array]) { Write-Host "        itens: $($d.Count)" }
}
if ($adm) {
  foreach ($rota in "api/usuarios","api/permissoes","api/relatorios/gerencial") { Teste "GET $rota" { Api Get $rota } | Out-Null }
}

if ($Gravar) {
  $a = Teste "POST api/atendimentos (grava)" { Api Post "api/atendimentos" @{ tipoSolicitante = "Visitante"; solicitanteNome = "TESTE-INTEGRACAO"; contato = "teste@teste.com"; assunto = "Teste de integração"; descricao = "Registro criado pelo script de teste" } }
  if ($a) {
    Teste "PATCH api/atendimentos/{id}/status (Cancelado)" { Api Patch "api/atendimentos/$($a.id)/status" @{ status = "Cancelado"; providencia = "Teste encerrado" } } | Out-Null
    Teste "Persistência do atendimento (GET)" { $x = Api Get "api/atendimentos/$($a.id)"; if ($x.status -ne "Cancelado") { throw "status = $($x.status)" } } | Out-Null
  }
  if ($adm) {
    $c = Teste "POST api/cursos (grava)" { Api Post "api/cursos" @{ codigo = "TESTE-INTEGRACAO"; titulo = "Curso de teste de integração"; categoria = "Teste"; cargaHoraria = 10; nivelMinimo = 1; vagasTotais = 5; ativo = $true } }
    if ($c) {
      Teste "PUT api/cursos/{id}" { Api Put "api/cursos/$($c.id)" @{ codigo = "TESTE-INTEGRACAO"; titulo = "Curso de teste (editado)"; categoria = "Teste"; cargaHoraria = 12; nivelMinimo = 1; vagasTotais = 5; ativo = $true } } | Out-Null
      Teste "PATCH api/cursos/{id}/ativo (false)" { Api Patch "api/cursos/$($c.id)/ativo" @{ ativo = $false } } | Out-Null
      Teste "Persistência do curso (GET)" { $x = Api Get "api/cursos/$($c.id)"; if ($x.curso.titulo -ne "Curso de teste (editado)" -or $x.curso.ativo) { throw "dados não batem" } } | Out-Null
    }
  }
}
Write-Host "`nResultado: $ok OK, $falhas falha(s)" -ForegroundColor $(if ($falhas) { "Red" } else { "Green" })
