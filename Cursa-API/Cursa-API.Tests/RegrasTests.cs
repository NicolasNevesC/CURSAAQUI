using CursaAqui_API.Models;
using CursaAqui_API.Services;

namespace Cursa_API.Tests;

// Testes das regras de progresso e XP (Services/Servicos.cs, classe Regras).
public class RegrasTests
{
    private static Tentativa Prova(bool aprovada, decimal percentual = 100, decimal nota = 9) =>
        new() { Aprovada = aprovada, PercentualAcerto = percentual, NotaObtida = nota };

    // ---------- CalcularProgresso ----------

    [Fact]
    public void SoMaterialAcessado_Vale30()
    {
        var m = new Matricula { MaterialAcessado = true };
        Assert.Equal(30, Regras.CalcularProgresso(m, null));
    }

    [Fact]
    public void EstudoConcluido_TambemVale30()
    {
        var m = new Matricula { EstudoConcluido = true };
        Assert.Equal(30, Regras.CalcularProgresso(m, null));
    }

    [Fact]
    public void MaterialEProvaAprovada_Vale100()
    {
        var m = new Matricula { MaterialAcessado = true };
        Assert.Equal(100, Regras.CalcularProgresso(m, Prova(aprovada: true)));
    }

    [Fact]
    public void ProvaAprovadaSemMaterial_Vale70()
    {
        Assert.Equal(70, Regras.CalcularProgresso(new Matricula(), Prova(aprovada: true)));
    }

    [Fact]
    public void Reprovado_RecebeProporcionalAosAcertos()
    {
        // 30 do material + 80% de 35 = 30 + 28
        var m = new Matricula { MaterialAcessado = true };
        Assert.Equal(58, Regras.CalcularProgresso(m, Prova(aprovada: false, percentual: 80)));
    }

    [Fact]
    public void Reprovado_NuncaPassaDe65()
    {
        var m = new Matricula { MaterialAcessado = true };
        Assert.Equal(65, Regras.CalcularProgresso(m, Prova(aprovada: false, percentual: 100)));
    }

    [Fact]
    public void Reprovado_ArredondaParaCima()
    {
        // 50% de 35 = 17,5, arredondado para 18
        Assert.Equal(18, Regras.CalcularProgresso(new Matricula(), Prova(aprovada: false, percentual: 50)));
    }

    // ---------- AdicionarXp ----------

    [Fact]
    public void XpAbaixoDoLimite_NaoSobeDeNivel()
    {
        var aluno = new Aluno();
        Assert.False(Regras.AdicionarXp(aluno, 500));
        Assert.Equal(1, aluno.Nivel);
        Assert.Equal(500, aluno.Xp);
    }

    [Fact]
    public void XpAcimaDoLimite_SobeDeNivelESobraPassaAdiante()
    {
        var aluno = new Aluno();
        Assert.True(Regras.AdicionarXp(aluno, 1200));
        Assert.Equal(2, aluno.Nivel);
        Assert.Equal(200, aluno.Xp);
    }

    [Fact]
    public void MuitoXp_SobeVariosNiveis()
    {
        // nível 1 precisa de 1000, nível 2 de 2000: 3500 - 1000 - 2000 = 500 no nível 3
        var aluno = new Aluno();
        Regras.AdicionarXp(aluno, 3500);
        Assert.Equal(3, aluno.Nivel);
        Assert.Equal(500, aluno.Xp);
    }

    // ---------- Atualizar ----------

    [Fact]
    public void Concluir_DaMilXpEConcluiAMatricula()
    {
        var aluno = new Aluno();
        var m = new Matricula { MaterialAcessado = true };

        var r = Regras.Atualizar(m, aluno, Prova(aprovada: true, nota: 8.5m));

        Assert.True(r.ConcluiuAgora);
        Assert.Equal(1000, r.XpGanho);
        Assert.Equal(StatusMatricula.Concluida, m.Status);
        Assert.Equal(8.5m, m.NotaFinal);
        Assert.Equal(2, aluno.Nivel);
    }

    [Fact]
    public void ConcluirDuasVezes_NaoDaXpDeNovo()
    {
        var aluno = new Aluno();
        var m = new Matricula { MaterialAcessado = true };
        Regras.Atualizar(m, aluno, Prova(aprovada: true));

        var segunda = Regras.Atualizar(m, aluno, Prova(aprovada: true));

        Assert.False(segunda.ConcluiuAgora);
        Assert.Equal(0, segunda.XpGanho);
        Assert.Equal(2, aluno.Nivel);
        Assert.Equal(0, aluno.Xp);
    }

    [Fact]
    public void Reprovado_NaoConcluiOCurso()
    {
        var aluno = new Aluno();
        var m = new Matricula { MaterialAcessado = true };

        var r = Regras.Atualizar(m, aluno, Prova(aprovada: false, percentual: 80));

        Assert.False(r.ConcluiuAgora);
        Assert.Equal(58, m.ProgressoPercentual);
        Assert.Equal(StatusMatricula.Ativa, m.Status);
        Assert.Equal(0, aluno.Xp);
    }
}
